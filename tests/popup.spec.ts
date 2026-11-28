import { chromium, expect, test } from '@playwright/test'
import path from 'node:path'

test('popup shows just the workspace for its window and keeps a long title within its width', async ({}, info) => {
  const extension = path.resolve('dist')
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  })
  try {
    const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    await ctx.route('https://research.example.test/**', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<title>Gateway notes</title>' }),
    )
    const article = await ctx.newPage()
    await article.goto('https://research.example.test/fees')
    const popup = await ctx.newPage()
    await popup.goto(origin + '/popup.html')
    const current =
      'Compare payment gateways for subscriptions, renewals and international card fees'
    const unrelated =
      'Unrelated project with a very long workspace title that should stay in the dashboard'
    for (const name of [unrelated, current]) {
      await popup.getByLabel('Workspace name').fill(name)
      await popup.getByLabel('Next action').fill('Compare refund fees')
      await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
      await expect(popup.getByRole('status')).toContainText('Saved 1 tabs')
    }
    await expect(popup.getByRole('button', { name: /^Resume/ })).toHaveCount(0)
    const dash = await ctx.newPage()
    await dash.goto(origin + '/dashboard.html')
    const card = dash
      .getByRole('article')
      .filter({ has: dash.getByRole('heading', { name: current, exact: true }) })
    await card.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(card.locator('.status')).toHaveText('active')
    await worker.evaluate(async (origin) => {
      const entries = await chrome.storage.session.get(null)
      const entry = Object.entries(entries).find(([key]) => key.startsWith('autosave:'))!
      await chrome.tabs.create({
        windowId: (entry[1] as { windowId: number }).windowId,
        url: origin + '/popup.html?layout',
      })
    }, origin)
    await expect
      .poll(() => ctx.pages().some((page) => page.url() === origin + '/popup.html?layout'))
      .toBe(true)
    const active = ctx.pages().find((page) => page.url() === origin + '/popup.html?layout')!
    await active.setViewportSize({ width: 390, height: 600 })
    await expect(active.getByRole('heading', { name: current, exact: true })).toBeVisible()
    await expect(active.getByText('Compare refund fees')).toBeVisible()
    await expect(active.getByRole('button', { name: 'Pause auto-save' })).toBeVisible()
    await expect(active.getByText(unrelated)).toHaveCount(0)
    await expect(active.getByRole('button', { name: /^Resume/ })).toHaveCount(0)
    await expect(active.getByLabel('Resume destination')).toHaveCount(0)
    await expect(active.getByText('Set shortcut')).toHaveCount(0)
    expect(await active.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await active.locator('main').screenshot({ path: info.outputPath('popup.png') })
    await active.getByRole('button', { name: 'Save this link for later' }).click()
    await active.getByRole('button', { name: 'Back to workspace' }).click()
    await expect(active.getByRole('heading', { name: current })).toBeVisible()
    await active.getByRole('button', { name: 'Pause auto-save' }).click()
    await expect(active.getByText('Last resumed here')).toBeVisible()
    await expect(active.getByText('Auto-saving', { exact: true })).toHaveCount(0)
    await expect(popup.getByRole('heading', { name: 'Freeze a task' })).toBeVisible()
  } finally {
    await ctx.close()
  }
})
