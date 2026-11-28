import { chromium, expect, test } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const dist = path.resolve('dist')
const launch = (profile: string, extension = dist) => chromium.launchPersistentContext(profile, {
  channel: 'chromium', args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
})

test('Saved state survives a browser crash and restores discarded, redirected and offline URLs', async ({}, info) => {
  test.setTimeout(60000)
  const server = createServer((req, res) => {
    if (req.url === '/redirect') { res.writeHead(302, { Location: '/article' }); res.end(); return }
    res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
    res.end('<title>Generic site heading</title>')
  })
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok))
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const profile = info.outputPath('profile')
  let ctx = await launch(profile)
  try {
    const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker')
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    const article = await ctx.newPage()
    await article.goto(base + '/redirect')
    const second = await ctx.newPage()
    await second.goto(base + '/offline')
    const privateWindow = await ctx.browser()!.newContext()
    const privatePage = await privateWindow.newPage()
    await privatePage.goto(base + '/private')
    expect(await worker.evaluate(() => chrome.extension.isAllowedIncognitoAccess())).toBe(false)
    expect(await worker.evaluate(async () => (await chrome.tabs.query({})).some(t => t.url?.endsWith('/private')))).toBe(false)
    const popup = await ctx.newPage()
    await popup.goto(origin + '/popup.html')
    await worker.evaluate(async url => {
      const tab = (await chrome.tabs.query({})).find(t => t.url === url)!
      await chrome.tabs.discard(tab.id!)
    }, base + '/article')
    await expect.poll(() => worker.evaluate(async url => (await chrome.tabs.query({})).some(t => t.url === url && t.discarded),base + '/article')).toBe(true)
    await popup.reload()
    await expect(popup.getByText(/2 eligible/)).toBeVisible()
    await popup.getByLabel('Where you left off').fill('Compare my two articles. One source was redirected.')
    await expect(popup.getByLabel('Workspace name')).toHaveValue('Compare my two articles')
    await popup.getByLabel('Close captured tabs').check()
    await popup.getByRole('button', {name:'Freeze workspace'}).click()
    await expect(popup.getByRole('heading', {name:'Compare my two articles saved'})).toBeVisible()
    await popup.getByRole('button', {name:'Keep tabs open'}).click()
    await expect(popup.getByRole('button', {name:'Freeze workspace'})).toBeVisible()
    await privateWindow.close()
    const cdp = await ctx.newCDPSession(popup)
    const stopped = ctx.waitForEvent('close')
    await cdp.send('Browser.crash').catch(() => undefined)
    await stopped
    ctx = await launch(profile)
    const dash = await ctx.newPage()
    await dash.goto(origin + '/dashboard.html')
    await expect(dash.getByRole('heading', { name:'Compare my two articles' })).toBeVisible()
    await dash.getByText('View tabs', {exact:true}).click()
    const urls = await dash.locator('.tab-list a').evaluateAll(links => links.map(a => a.getAttribute('href')))
    expect(urls).toEqual([base + '/article',base + '/offline'])
    await ctx.setOffline(true)
    await dash.getByRole('button', {name:'Resume',exact:true}).click()
    await expect(dash.getByRole('status')).toContainText('Opened 2')
    await expect.poll(() => dash.evaluate(async () => (await chrome.windows.getAll({populate:true})).map(w => w.tabs?.map(t => t.pendingUrl || t.url)))).toContainEqual(urls)
    expect(ctx.pages().some(page => page.url().includes('/reminder.html'))).toBe(false)
  } finally {
    await ctx.close()
    server.closeAllConnections()
    server.close()
  }
})

test('Missing tab access gives a recovery message and prevents freezing', async ({}, info) => {
  const extension = info.outputPath('restricted')
  await fs.cp(dist, extension, { recursive:true })
  const manifestFile = path.join(extension,'manifest.json')
  const manifest = JSON.parse(await fs.readFile(manifestFile,'utf8'))
  delete manifest.commands._execute_action.suggested_key
  manifest.permissions = manifest.permissions.filter((p: string) => p !== 'tabs')
  await fs.writeFile(manifestFile, JSON.stringify(manifest))
  const ctx = await launch(info.outputPath('profile'),extension)
  try {
    const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker')
    const popup = await ctx.newPage()
    await popup.goto('chrome-extension://' + new URL(worker.url()).host + '/popup.html')
    await expect(popup.getByRole('alert').filter({hasText:'Tab access is missing'})).toBeVisible()
    await expect(popup.getByRole('button',{name:'Freeze workspace'})).toBeDisabled()
    await expect(popup.getByRole('button',{name:'Set shortcut'})).toHaveCount(0)
    await popup.goto('chrome-extension://' + new URL(worker.url()).host + '/dashboard.html')
    await popup.getByRole('button',{name:'Settings',exact:true}).click()
    await expect(popup.getByRole('button',{name:'Set shortcut'})).toBeVisible()
  } finally { await ctx.close() }
})
