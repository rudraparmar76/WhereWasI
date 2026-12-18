import { chromium, expect, test, type Page, type TestInfo } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const origins = ['http://127.0.0.1/*', 'https://www.youtube.com/*']

async function launch(info: TestInfo, approval: 'fixture' | 'off' | 'optional' = 'fixture') {
  const extension = info.outputPath('installed')
  await fs.cp(path.resolve('dist'), extension, { recursive: true })
  const manifestPath = path.join(extension, 'manifest.json')
  const run = async () => {
    const executablePath = process.env.WHEREWASI_BROWSER
    const native = executablePath && /(?:msedge|chrome)\.exe$/i.test(executablePath)
    const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
      channel: 'chromium', executablePath,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: native ? ['--enable-unsafe-extension-debugging'] :
        ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    })
    if (native) {
      const cdp = await ctx.browser()!.newBrowserCDPSession()
      const { id } = await cdp.send('Extensions.loadUnpacked', { path: extension })
      const start = await ctx.newPage()
      await start.goto('chrome-extension://' + id + '/dashboard.html')
      await start.close()
    }
    return ctx
  }
  if (approval !== 'off') {
    // Browser permission prompts are outside the page. Only the temporary test copy
    // receives fixture hosts. The site controls test switches back to optional grants.
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
    await fs.writeFile(manifestPath, JSON.stringify({ ...manifest, host_permissions: origins }))
  }
  if (approval === 'optional') {
    const seed = await run()
    try {
      const worker = seed.serviceWorkers()[0] ?? await seed.waitForEvent('serviceworker', { timeout: 7000 })
      expect(await worker.evaluate(async () => (await chrome.permissions.getAll()).origins)).toEqual(expect.arrayContaining(origins))
      const page = await seed.newPage()
      await page.goto('chrome-extension://' + new URL(worker.url()).host + '/dashboard.html')
      await page.getByRole('button', { name: 'Settings' }).click()
      await expect(page.locator('.deep-settings .status')).toHaveText('Approved sites')
    } finally {
      await seed.close()
    }
    await fs.copyFile('dist/manifest.json', manifestPath)
  }
  const ctx = await run()
  const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker', { timeout: 8000 })
  const base = 'chrome-extension://' + new URL(worker.url()).host
  if (approval !== 'off') {
    const permissions = await worker.evaluate(async () => ({
      required: chrome.runtime.getManifest().host_permissions ?? [],
      granted: (await chrome.permissions.getAll()).origins,
    }))
    if (approval === 'optional') expect(permissions.required).toEqual([])
    expect(permissions.granted).toEqual(expect.arrayContaining(origins))
  }
  const open = async (url: string) => {
    const page = await ctx.newPage()
    await page.goto(url)
    return page
  }
  const dashboard = await open(base + '/dashboard.html')
  const freeze = async (name: string) => {
    const popup = await open(base + '/popup.html')
    await popup.getByLabel('Workspace name').fill(name)
    await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved')
    return popup
  }
  return { ctx, worker, dashboard, base, open, freeze }
}

const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' })
  res.end('<title>Reference ' + req.url + '</title><body style="margin:0;width:3000px;height:6000px">' +
    '<input value="never-export-this">' +
    (req.url === '/late' ? '<script>document.body.style.height="100px";setTimeout(()=>document.body.style.height="6000px",750)</script>' : ''))
})
let site: string
test.beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  site = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})
test.afterAll(() => {
  server.closeAllConnections()
  server.close()
})
test.setTimeout(90000)

async function exported(dash: Page) {
  await dash.getByRole('button', { name: 'Settings', exact: true }).click()
  const download = dash.waitForEvent('download')
  await dash.getByRole('button', { name: 'Export JSON' }).click()
  const json = await fs.readFile((await (await download).path())!, 'utf8')
  expect(json).not.toContain('never-export-this')
  return JSON.parse(json)
}

test('1 · off by default, with normal Freeze still available', async ({}, info) => {
  const { ctx, open, dashboard, freeze } = await launch(info, 'off')
  try {
    const article = await open(site + '/off')
    await article.evaluate(() => scrollTo(0, 830))
    await freeze('No permissions')
    const data = await exported(dashboard)
    expect(data.tabs[0].progress).toBeUndefined()
    await expect(dashboard.locator('.deep-settings .status')).toHaveText('Off')
    await expect(dashboard.getByRole('button', { name: 'Allow YouTube' })).toBeVisible()
    await dashboard.getByLabel('Website', { exact: true }).fill('javascript://bad')
    await dashboard.getByRole('button', { name: 'Allow site', exact: true }).click()
    await expect(dashboard.getByRole('alert')).toContainText('eligible website')
  } finally { await ctx.close() }
})

test('2 and 4 · restore delayed content, persist new progress on window close, and render progress', async ({}, info) => {
  const { ctx, dashboard: dash, open, freeze } = await launch(info)
  try {
    const article = await open(site + '/late')
    await expect.poll(() => article.evaluate(() => document.body.scrollHeight)).toBe(6000)
    await article.evaluate(() => scrollTo(240, 1800))
    await freeze('Long article')
    await dash.getByText('View tabs', { exact: true }).click()
    await expect(dash.getByRole('progressbar')).toBeVisible()
    await article.close()
    const resume = dash.getByRole('button', { name: 'Resume', exact: true })
    await resume.click()
    const find = () => ctx.pages().find((page) => page.url() === site + '/late')
    await expect.poll(() => find()?.evaluate(() => [scrollX, scrollY])).toEqual([240, 1800])
    const restored = find()!
    await restored.bringToFront()
    await restored.mouse.wheel(0, 500)
    await expect.poll(() => restored.evaluate(() => scrollY)).toBe(2300)
    await expect.poll(() => dash.getByRole('progressbar').getAttribute('value')).toBe(
      String(await restored.evaluate(() => Math.round(230000 / (6000 - innerHeight)))),
    )
    await dash.setViewportSize({ width: 360, height: 800 })
    expect(await dash.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    await dash.locator('.cards').screenshot({ path: info.outputPath('progress.png') })
    const id = await dash.evaluate(async () =>
      (await chrome.tabs.query({})).find((t) => t.url?.endsWith('/late'))!.windowId)
    await dash.evaluate((id) => chrome.windows.remove(id), id)
    await expect(dash.locator('.cards .status')).toHaveText('frozen')
    await resume.click()
    await expect.poll(() => find()?.evaluate(() => scrollY)).toBe(2300)
  } finally { await ctx.close() }
})

test('3 · video time, pause, speed and ad protection on a YouTube watch page fixture', async ({}, info) => {
  const { ctx, dashboard: dash, open, freeze } = await launch(info)
  try {
    const media = await fs.readFile('marketing/WhereWasI-Promo.mp4')
    const url = 'https://www.youtube.com/watch?v=fixture'
    await ctx.route('https://www.youtube.com/**', (route) => route.fulfill({
      contentType: 'text/html',
      body: '<title>Tutorial</title><div id="movie_player"><video muted class="html5-main-video" src="data:video/mp4;base64,' +
        media.toString('base64') + '"></video></div>',
    }))
    const page = await open(url)
    const video = page.locator('video')
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(9)
    const seek = (seconds: number, rate: number) => video.evaluate((v: HTMLVideoElement, args) => {
      v.currentTime = args.seconds
      v.playbackRate = args.rate
    }, { seconds, rate })
    await seek(7, 1.5)
    await freeze('Course')
    await dash.getByText('View tabs', { exact: true }).click()
    await expect(dash.locator('.progress-meter')).toContainText('0:07')
    await seek(0, 1)
    await dash.getByLabel('Resume destination').selectOption('current')
    await dash.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) =>
      [Math.floor(v.currentTime), v.playbackRate, v.paused])).toEqual([7, 1.5, true])
    await seek(9, 1.25)
    await expect(dash.locator('.progress-meter')).toContainText('0:09')
    await page.locator('#movie_player').evaluate((node) => node.classList.add('ad-showing'))
    await seek(1, 1)
    const data = await exported(dash)
    expect(data.tabs[0].progress.video).toMatchObject({ seconds: 9, rate: 1.25 })
  } finally { await ctx.close() }
})

test('5 · Rewind and Read later carry progress through a close, recovery and one-time resume', async ({}, info) => {
  const { ctx, dashboard: dash, open, freeze } = await launch(info)
  try {
    const url = site + '/lesson'
    const page = await open(url)
    await page.evaluate(() => scrollTo(0, 1250))
    const keep = await open(site + '/keep')
    const popup = await freeze('Lessons')
    await page.close()
    await keep.close()
    const resume = dash.getByRole('button', { name: 'Resume', exact: true })
    await resume.click()
    const current = () => ctx.pages().find((p) => p.url() === url)
    const position = () => current()?.evaluate(() => scrollY)
    await expect.poll(position).toBe(1250)
    await current()!.close()
    await dash.getByText('Rewind · 1').click()
    await expect(dash.locator('.rewind progress')).toBeVisible()
    await dash.getByRole('button', { name: /Restore Reference/ }).click()
    await expect.poll(position).toBe(1250)
    // Brave can ask for confirmation when closing several tabs in one window.
    await dash.evaluate(async () => {
      const tab = (await chrome.tabs.query({})).find((item) => item.url?.endsWith('/keep'))
      await chrome.tabs.remove(tab!.id!)
    })
    await expect(dash.locator('.metadata')).toContainText('1 tab')
    const activeId = await dash.evaluate(async () =>
      (await chrome.tabs.query({})).find((tab) => tab.url?.endsWith('/lesson'))!.windowId)
    await dash.evaluate((id) => chrome.windows.remove(id), activeId)
    await expect(dash.locator('.cards .status')).toHaveText('frozen')
    const copy = await open(url)
    await copy.evaluate(() => scrollTo(0, 2150))
    await popup.getByRole('button', { name: 'Save this link for later' })
      .evaluate((button: HTMLButtonElement) => button.click())
    await popup.getByLabel('Workspace', { exact: true }).selectOption({ label: 'Lessons' })
    await popup.getByLabel('Open on next resume').check()
    await popup.getByRole('button', { name: 'Save link', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved to Read later')
    await copy.close()
    await dash.getByText('Read later · 1').click()
    await expect(dash.locator('.later-row progress')).toBeVisible()
    await expect(dash.locator('.metadata')).toContainText('0 tabs')
    await resume.click()
    await expect.poll(position).toBe(2150)
    await expect(dash.getByLabel('Open on next resume')).not.toBeChecked()
    await current()!.close()
    await dash.getByRole('link', { name: /Reference \/lesson/ }).click()
    await expect.poll(position).toBe(2150)
    await dash.getByRole('button', { name: 'Mark done' }).click()
    await expect(dash.locator('.later-row')).toHaveCount(0)
    expect((await exported(dash)).readLater).toEqual([])
  } finally { await ctx.close() }
})

test('6 · site controls, exclusions, privacy, and clearing checkpoints', async ({}, info) => {
  const { ctx, dashboard: dash, open, freeze } = await launch(info, 'optional')
  try {
    const settings = dash.locator('.deep-settings')
    const page = await open(site + '/control')
    await page.evaluate(() => scrollTo(0, 600))
    await open(site + '/private?access_token=never-export-this')
    await freeze('Permissions')
    const data = await exported(dash)
    expect(data.tabs).toHaveLength(1)
    expect(data.tabs[0]).toMatchObject({ url: site + '/control', progress: { scroll: { y: 600 } } })
    await expect(settings.locator('.status')).toHaveText('Approved sites')
    await settings.getByLabel('Website', { exact: true }).fill(site + '/control')
    await settings.getByRole('button', { name: 'Allow site', exact: true }).click()
    await expect(dash.getByRole('status')).toContainText('Deep Resume enabled')
    await settings.getByLabel('Remember playback speed').click()
    await expect(settings.getByLabel('Remember playback speed')).not.toBeChecked()
    await settings.locator('li').filter({ hasText: '127.0.0.1' }).getByRole('button').click()
    await expect(settings.locator('li').filter({ hasText: '127.0.0.1' })).toHaveCount(0)
    await page.evaluate(() => scrollTo(0, 1020))
    await freeze('Access revoked')
    const after = await exported(dash)
    const revoked = after.workspaces.find((w: { name: string }) => w.name === 'Access revoked')
    expect(after.tabs.find((t: { workspaceId: string }) => t.workspaceId === revoked.id).progress).toBeUndefined()
    await dash.getByLabel('Domain', { exact: true }).fill('127.0.0.1')
    await dash.getByRole('button', { name: 'Add exclusion' }).click()
    await expect(dash.getByRole('status')).toContainText('Exclusion saved')
    expect((await exported(dash)).tabs.every((tab: { progress?: unknown }) => !tab.progress)).toBe(true)
    await settings.getByRole('button', { name: 'Turn off Deep Resume' }).click()
    await expect(settings.locator('.status')).toHaveText('Off')
    expect(await dash.evaluate(async () => (await chrome.permissions.getAll()).origins)).toEqual([])
  } finally { await ctx.close() }
})

test('6 · checkpoint a large workspace and clear its positions independently', async ({}, info) => {
  const { ctx, dashboard: dash, open, freeze } = await launch(info)
  try {
    for (let index = 1; index <= 20; index++) {
      const article = await open(site + '/chapter-' + index)
      await article.evaluate((index) => scrollTo(0, index * 100), index)
    }
    const started = Date.now()
    await freeze('Handbook')
    const elapsed = Date.now() - started
    expect(elapsed).toBeLessThan(15000)
    const data = await exported(dash)
    expect(data.tabs).toHaveLength(20)
    for (const tab of data.tabs) expect(tab.progress.scroll.y).toBe(100 * (tab.position + 1))
    console.log('Captured 20 positions including popup launch in', elapsed, 'ms')
    dash.once('dialog', (dialog) => dialog.accept())
    await dash.getByRole('button', { name: 'Clear saved progress' }).click()
    await expect(dash.getByRole('status')).toContainText('timestamps cleared')
    const cleared = await exported(dash)
    expect(cleared.tabs).toHaveLength(20)
    expect(cleared.tabs.every((tab: { progress?: unknown }) => !tab.progress)).toBe(true)
  } finally { await ctx.close() }
})
