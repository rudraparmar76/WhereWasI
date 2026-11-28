import { chromium, expect, test } from '@playwright/test'
import path from 'node:path'

test('a workspace with only one reading link can retry a failed background open and keep focus', async ({}, info) => {
  const extension = path.resolve('dist')
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  })
  try {
    const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    const guide = 'https://reading.example.test/guide'
    await ctx.route(guide, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Reading guide</title>' }),
    )
    const article = await ctx.newPage()
    await article.goto(guide)
    const popup = await ctx.newPage()
    await popup.goto(origin + '/popup.html')
    await popup.getByLabel('Workspace name').fill('Reading desk')
    await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved 1 tabs')
    await article.bringToFront()
    await popup
      .getByRole('button', { name: 'Save this link for later' })
      .evaluate((b: HTMLButtonElement) => b.click())
    await expect(popup.locator('.url')).toHaveText(guide)
    await popup.getByLabel('Workspace', { exact: true }).selectOption({ label: 'Reading desk' })
    await popup.getByLabel('Open on next resume').check()
    await popup.getByRole('button', { name: 'Save link', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved to Read later')
    await article.close()
    const dash = await ctx.newPage()
    await dash.goto(origin + '/dashboard.html')
    await expect(dash.locator('.metadata')).toContainText('0 tabs')
    await dash.getByText('Read later · 1').click()
    const toggle = dash.getByLabel('Open on next resume')
    await expect(toggle).toBeChecked()
    await dash.getByLabel('Resume destination').selectOption('current')

    // Reject a single Chrome create call, then allow the real API to handle the retry.
    await worker.evaluate((url) => {
      const create = chrome.tabs.create.bind(chrome.tabs)
      chrome.tabs.create = ((options: chrome.tabs.CreateProperties) => {
        if (options.url === url) {
          chrome.tabs.create = create
          return Promise.reject(new Error('Injected tab creation failure'))
        }
        return create(options)
      }) as typeof chrome.tabs.create
    }, guide)
    const resume = dash.getByRole('button', { name: 'Resume', exact: true })
    await resume.click()
    await expect(dash.getByRole('alert')).toContainText('could not reopen')
    await expect(toggle).toBeChecked()
    await resume.click()
    await expect(dash.getByRole('status')).toContainText('Opened 1')
    await expect(toggle).not.toBeChecked()
    const active = await dash.evaluate(
      async () => (await chrome.tabs.query({ currentWindow: true, active: true }))[0]?.url,
    )
    expect(active).toBe(origin + '/dashboard.html')
    await worker.evaluate(async (url) => {
      const matches = (await chrome.tabs.query({})).filter(
        (tab) => (tab.pendingUrl || tab.url) === url,
      )
      await chrome.tabs.remove(matches.map((tab) => tab.id!))
    }, guide)
    await resume.click()
    await expect(dash.getByRole('status')).toContainText('Opened 0 · Reused 0')
    await expect(dash.locator('.metadata')).toContainText('0 tabs')
  } finally {
    await ctx.close()
  }
})
