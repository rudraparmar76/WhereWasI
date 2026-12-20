import { chromium, expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'

const all = ['http://*/*', 'https://*/*']
const article = 'https://course.example.test'
const youtube = 'https://www.youtube.com/*'
const hint = (p: Page) => p.getByRole('region', { name: 'Try Deep Resume' })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const origins = (p: Page) => p.evaluate(async () => (await chrome.permissions.getAll()).origins?.sort())
const welcomes = (ctx: BrowserContext) => ctx.pages().filter(p => p.url().endsWith('/welcome.html'))
test.setTimeout(90000)

const executablePath = process.env.WHEREWASI_BROWSER
const temporaryInstall = Boolean(executablePath && /(?:msedge|chrome)\.exe$/i.test(executablePath))

async function launch(info: TestInfo, extension = path.resolve('dist')) {
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium', executablePath,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: temporaryInstall ? ['--enable-unsafe-extension-debugging'] :
      ['--load-extension=' + extension, '--disable-extensions-except=' + extension],
  })
  if (temporaryInstall) {
    const cdp = await ctx.browser()!.newBrowserCDPSession()
    await cdp.send('Extensions.loadUnpacked', { path: extension })
  }
  return ctx
}

async function firstRun(ctx: BrowserContext) {
  await expect.poll(() => welcomes(ctx).length, { timeout: 15000 }).toBe(1)
  const welcome = welcomes(ctx)[0]
  await expect(welcome.getByRole('heading', { level: 1 })).toBeVisible()
  return welcome
}

async function dashboard(ctx: BrowserContext, base: string) {
  const page = await ctx.newPage()
  await page.goto(base + '/dashboard.html')
  await expect(page.getByRole('heading', { name: 'All workspaces' })).toBeVisible()
  return page
}

test('first install, skip, dismiss across dashboards and restart without onboarding', async ({}, info) => {
  let ctx = await launch(info)
  try {
    const p = await firstRun(ctx)
    const base = await p.evaluate(() => location.origin)
    expect(await origins(p)).toEqual([])
    await p.screenshot({ path: info.outputPath('welcome.png') })
    for (const width of [320, 768, 1280]) {
      await p.setViewportSize({ width, height: 720 })
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await button(p, 'Maybe later').click()
    await expect(p.getByRole('status')).toContainText('anytime in Settings')
    await expect(hint(p)).toHaveCount(0)
    expect(welcomes(ctx)).toHaveLength(0)
    await p.reload()
    await expect(hint(p)).toBeVisible()
    const other = await dashboard(ctx, base)
    await expect(hint(other)).toBeVisible()
    await other.setViewportSize({ width: 320, height: 740 })
    expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await button(other, 'Dismiss').click()
    await expect(hint(p)).toHaveCount(0)
    await expect(hint(other)).toHaveCount(0)
    await ctx.close()
    ctx = await launch(info)
    const reopened = await dashboard(ctx, base)
    await button(reopened, 'Settings').click()
    await expect(reopened.locator('.deep-settings .status')).toHaveText('Off')
    await button(reopened, 'All workspaces').click()
    await expect(hint(reopened)).toHaveCount(0)
    expect(welcomes(ctx)).toHaveLength(0)
    expect(await origins(reopened)).toEqual([])
  } finally { await ctx.close() }
})

test('unavailable local storage explains the problem and retry recovers without site access', async ({}, info) => {
  const ctx = await launch(info)
  try {
    const p = await firstRun(ctx)
    await p.addInitScript(() => {
      if (sessionStorage.getItem('failedOnce')) return
      sessionStorage.setItem('failedOnce', 'true')
      IDBFactory.prototype.open = () => { throw new DOMException('Test storage failure', 'SecurityError') }
    })
    await p.reload()
    await expect(p.getByRole('alert')).toContainText('local storage')
    await expect(button(p, 'Enable Deep Resume on all sites')).toBeDisabled()
    await expect(button(p, 'Choose specific websites')).toBeDisabled()
    await expect(button(p, 'Maybe later')).toBeEnabled()
    await button(p, 'Retry setup').click()
    await button(p, 'Choose specific websites').click()
    await expect(p.getByLabel('Website', { exact: true })).toBeVisible()
    expect(await origins(p)).toEqual([])
  } finally { await ctx.close() }
})

test('close welcome, decline dashboard suggestion, still freeze and resume normally', async ({}, info) => {
  const ctx = await launch(info)
  try {
    const welcome = await firstRun(ctx)
    const base = await welcome.evaluate(() => location.origin)
    await welcome.close()
    const p = await dashboard(ctx, base)
    await expect(hint(p)).toBeVisible()
    await simulateDenial(p)
    await button(p, 'Enable Deep Resume').click()
    await expect(p.getByRole('status')).toContainText('declined')
    await expect(hint(p)).toHaveCount(0)
    expect(await origins(p)).toEqual([])
    await checkArticle(ctx, p, false)
  } finally { await ctx.close() }
})

// Native browser prompts aren't DOM elements. Simulate the user's negative response
// only at the API boundary and verify we ask for exactly the intended access.
async function simulateDenial(p: Page) {
  await p.evaluate((expected) => {
    chrome.permissions.request = (async ({ origins }: chrome.permissions.Permissions) => {
      if (!navigator.userActivation.isActive || JSON.stringify(origins?.sort()) !== JSON.stringify(expected))
        throw Error('Unexpected request')
      return false
    }) as typeof chrome.permissions.request
  }, all)
}

test('invalid site, back, and denied all-sites request land safely with no repeat prompt', async ({}, info) => {
  const ctx = await launch(info)
  try {
    const p = await firstRun(ctx)
    await button(p, 'Choose specific websites').click()
    for (const site of ['javascript://bad', '*.example.test', 'https://user:pass@private.example.test']) {
      await p.getByLabel('Website', { exact: true }).fill(site)
      await button(p, 'Allow site').click()
      await expect(p.getByRole('alert')).toContainText('eligible website')
    }
    await button(p, 'Back').click()
    await simulateDenial(p)
    await button(p, 'Enable Deep Resume on all sites').click()
    await expect(p.getByRole('status')).toContainText('declined')
    await p.reload()
    await button(p, 'Settings').click()
    await expect(p.locator('.deep-settings .status')).toHaveText('Off')
    await button(p, 'All workspaces').click()
    await expect(hint(p)).toHaveCount(0)
    expect(await origins(p)).toEqual([])
  } finally { await ctx.close() }
})

async function checkArticle(ctx: BrowserContext, dash: Page, enabled: boolean) {
  const url = article + '/chapter'
  await ctx.route(url, route => route.fulfill({
    contentType: 'text/html', body: '<title>Course</title><body style="height:5000px">',
  }))
  const page = await ctx.newPage()
  await page.goto(url)
  await page.evaluate(() => scrollTo(0, 1360))
  const popup = await ctx.newPage()
  await popup.goto(new URL('/popup.html', dash.url()).href)
  await popup.getByLabel('Workspace name').fill('Photography')
  await button(popup, 'Freeze workspace').click()
  await expect(popup.getByRole('status')).toContainText('Saved 1 tabs')
  await page.close()
  await dash.getByText('View tabs', { exact: true }).click()
  await expect(dash.getByRole('progressbar')).toHaveCount(enabled ? 1 : 0)
  await button(dash, 'Resume').click()
  await expect.poll(() => ctx.pages().find(p => p.url() === url)?.evaluate(() => scrollY))
    .toBe(enabled ? 1360 : 0)
}

// Preapprove fixture hosts in a disposable profile. Chromium and Brave retain the
// grants on upgrade to the unmodified optional-only distribution. Chrome and Edge
// discard CDP-installed extensions on exit, so use fixed fixture grants there.
async function approvedProfile(info: TestInfo, sites: string[]) {
  const extension = info.outputPath('extension')
  const source = temporaryInstall ? 'dist' : process.env.WHEREWASI_PREVIOUS_BUILD || 'dist'
  await fs.cp(source, extension, { recursive: true })
  const file = path.join(extension, 'manifest.json')
  const manifest = JSON.parse(await fs.readFile(file, 'utf8'))
  expect(manifest.host_permissions).toBeUndefined()
  await fs.writeFile(file, JSON.stringify({ ...manifest, host_permissions: sites }))
  const seed = await launch(info, extension)
  if (temporaryInstall) {
    const welcome = await firstRun(seed)
    const base = await welcome.evaluate(() => location.origin)
    await welcome.close()
    return { ctx: seed, base }
  }
  let base: string
  try {
    const worker = seed.serviceWorkers()[0] ?? await seed.waitForEvent('serviceworker')
    base = 'chrome-extension://' + new URL(worker.url()).host
    const dash = await dashboard(seed, base)
    expect(await origins(dash)).toEqual(sites)
    // Finish first install before restarting. A browser can otherwise restore
    // the seed profile's open welcome tab alongside the upgraded extension.
    if (await fs.stat(path.join(extension, 'welcome.html')).then(() => true, () => false)) {
      const welcome = await firstRun(seed)
      await welcome.close()
    }
  } finally { await seed.close() }
  await fs.cp('dist', extension, { recursive: true, force: true })
  const ctx = await launch(info, extension)
  return { ctx, base }
}

// Show the pre-consent UI in the seeded profile. Only mask the first permission
// read on this page. The actual request and all subsequent reads use Chromium.
async function beforeConsent(p: Page, target: string) {
  await p.addInitScript(url => {
    if (location.href !== url) return
    const get = chrome.permissions.getAll
    chrome.permissions.getAll = (async () => {
      chrome.permissions.getAll = get
      return { origins: [] }
    }) as typeof chrome.permissions.getAll
    const request = chrome.permissions.request
    chrome.permissions.request = (async (args: chrome.permissions.Permissions) => {
      if (!navigator.userActivation.isActive) throw Error('Missing user gesture')
      sessionStorage.setItem('requested', JSON.stringify(args.origins?.sort()))
      return request(args)
    }) as typeof chrome.permissions.request
  }, target)
  await p.goto(target)
}

for (const entry of ['welcome', 'dashboard']) {
  test(entry + ' all-sites choice, defaults and real article restoration', async ({}, info) => {
    const { ctx, base } = await approvedProfile(info, all)
    try {
      const existing = await dashboard(ctx, base)
      await button(existing, 'Settings').click()
      await expect(existing.locator('.deep-settings .status')).toHaveText('All sites')
      await button(existing, 'All workspaces').click()
      expect(welcomes(ctx)).toHaveLength(0)
      await expect(hint(existing)).toHaveCount(0)
      const p = await ctx.newPage()
      await beforeConsent(p, base + '/' + entry + '.html')
      await button(p, entry === 'welcome' ? 'Enable Deep Resume on all sites' : 'Enable Deep Resume').click()
      await expect(p.getByRole('status')).toContainText('Deep Resume')
      expect(await p.evaluate(() => sessionStorage.getItem('requested'))).toBe(JSON.stringify(all))
      await expect(hint(p)).toHaveCount(0)
      expect(await origins(p)).toEqual(all)
      expect(await p.evaluate(() => chrome.runtime.getManifest().host_permissions))
        .toEqual(temporaryInstall ? all : undefined)
      await button(p, 'Settings').click()
      await expect(p.locator('.deep-settings .status')).toHaveText('All sites')
      for (const name of ['Remember reading positions', 'Remember YouTube timestamps', 'Remember playback speed'])
        await expect(p.getByLabel(name)).toBeChecked()
      await expect(p.getByLabel('Play resumed videos automatically')).not.toBeChecked()
      await button(p, 'All workspaces').click()
      await checkArticle(ctx, p, true)
      // Required fixture hosts cannot be revoked. Exercise revocation on the optional build.
      if (temporaryInstall) return
      await button(p, 'Settings').click()
      await button(p, 'Turn off Deep Resume').click()
      await expect(p.locator('.deep-settings .status')).toHaveText('Off')
      await button(p, 'All workspaces').click()
      await expect(hint(p)).toHaveCount(0)
      await expect(hint(existing)).toHaveCount(0)
    } finally { await ctx.close() }
  })
}

test('specific websites stay scoped, support YouTube and leave other sites untouched', async ({}, info) => {
  const sites = ['https://docs.example.test/*', youtube]
  const { ctx, base } = await approvedProfile(info, sites)
  try {
    const p = await ctx.newPage()
    await beforeConsent(p, base + '/welcome.html')
    await button(p, 'Choose specific websites').click()
    await p.getByLabel('Website', { exact: true }).fill('docs.example.test/chapter')
    await button(p, 'Allow site').click()
    await expect(p.locator('.feedback')).toContainText('Deep Resume enabled')
    expect(await p.evaluate(() => sessionStorage.getItem('requested'))).toBe(JSON.stringify([sites[0]]))
    await expect(p.locator('.approved')).toContainText('https://docs.example.test')
    await expect(p.locator('.approved')).toContainText('https://www.youtube.com')
    await button(p, 'Continue to dashboard').click()
    await expect(p.getByRole('status')).toContainText('Deep Resume is on')
    expect(await origins(p)).toEqual(sites)
    await expect(hint(p)).toHaveCount(0)
    await checkArticle(ctx, p, false)
    await button(p, 'Settings').click()
    await expect(p.locator('.deep-settings .status')).toHaveText('Approved sites')
  } finally { await ctx.close() }
})

test('YouTube shortcut asks only for www.youtube.com', async ({}, info) => {
  const { ctx, base } = await approvedProfile(info, [youtube])
  try {
    const p = await ctx.newPage()
    await beforeConsent(p, base + '/welcome.html')
    await button(p, 'Choose specific websites').click()
    await button(p, 'Allow YouTube').click()
    await expect(p.locator('.approved')).toContainText('https://www.youtube.com')
    await expect(button(p, 'Allow YouTube')).toHaveCount(0)
    expect(await p.evaluate(() => sessionStorage.getItem('requested'))).toBe(JSON.stringify([youtube]))
    await button(p, 'Continue to dashboard').click()
    await expect(p.getByRole('status')).toContainText('Deep Resume is on')
    expect(await origins(p)).toEqual([youtube])
  } finally { await ctx.close() }
})
