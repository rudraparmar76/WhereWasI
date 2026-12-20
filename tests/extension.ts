import { chromium, expect, type TestInfo } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'
const fixtureOrigins = ['http://127.0.0.1/*', 'https://www.youtube.com/*']

export async function launch(info: TestInfo, approval: 'fixture' | 'off' | 'optional' = 'fixture', origins = fixtureOrigins) {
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
