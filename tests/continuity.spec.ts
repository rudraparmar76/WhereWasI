import { chromium, expect, test } from '@playwright/test'
import path from 'node:path'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

test('select one topic, resume the right tab, then recover lost work across sessions', async ({}, info) => {
  test.setTimeout(90000)
  const extension = path.resolve('dist')
  const titles = new Map([['/intro', 'Stripe integration'], ['/fees', 'Stripe fees'],
    ['/album', 'Album'], ['/changed', 'Webhooks']])
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end('<title>' + titles.get(req.url!) + '</title>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  })
  try {
    const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker')
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    const docs = base + '/intro'
    const fees = base + '/fees'
    const unrelated = base + '/album'
    const changed = base + '/changed'
    for (const url of [docs, docs, unrelated, fees]) {
      const page = await ctx.newPage()
      await page.goto(url)
    }
    const popup = await ctx.newPage()
    await popup.setViewportSize({ width: 320, height: 550 })
    await popup.goto(origin + '/popup.html')
    await expect(popup.getByRole('link', { name: /Buy me a coffee/ })).toBeInViewport()
    await popup.getByRole('button', { name: 'Stripe · 2' }).click()
    await expect(popup.getByLabel('Workspace name')).toHaveValue('Stripe')
    await popup.getByText('Smart Freeze · 2 of 3 pages').click()
    await expect(popup.getByLabel(/Album/)).not.toBeChecked()
    expect(await popup.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await popup.locator('main').screenshot({ path: info.outputPath('topics.png') })
    await popup.getByLabel('Next action').fill('Check refund terms')
    await popup.getByLabel('Close captured tabs').check()
    await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
    await popup.getByRole('button', { name: 'Close saved tabs' }).click()
    await expect(popup.getByRole('status')).toContainText('Closed 3')
    expect(ctx.pages().some((p) => p.url() === unrelated)).toBe(true)
    const dash = await ctx.newPage()
    await dash.goto(origin + '/dashboard.html')
    const card = dash.getByRole('article')
    const resume = card.getByRole('button', { name: 'Resume', exact: true })
    const continueTask = async () => {
      await expect.poll(() => ctx.pages().some((p) => p.url().includes('/reminder.html?'))).toBe(true)
      const reminder = ctx.pages().find((p) => p.url().includes('/reminder.html?'))!
      const id = await reminder.evaluate(async () => (await chrome.windows.getCurrent()).id!)
      await reminder.getByRole('button', { name: 'Continue to task' }).click()
      return id
    }
    const focused = (windowId: number) => dash.evaluate(async (windowId) =>
      (await chrome.tabs.query({ windowId, active: true }))[0]?.url, windowId)
    await expect(card.locator('.last-tab')).toContainText('Stripe fees')
    await resume.click()
    const id = await continueTask()
    await expect.poll(() => focused(id)).toBe(fees)
    const getTab = async (windowId: number, url: string) => {
      const find = () => dash.evaluate(async ({ windowId, url }) =>
        (await chrome.tabs.query({ windowId })).find((tab) => tab.url === url && tab.status === 'complete')?.id,
        { windowId, url })
      await expect.poll(find).toBeDefined()
      return (await find())!
    }
    const article = await getTab(id, docs)
    await dash.evaluate(({ article, changed }) => chrome.tabs.update(article, { url: changed }), { article, changed })
    const search = dash.getByLabel('Search library')
    await search.fill('integration')
    const restore = card.getByRole('button', { name: 'Restore Stripe integration' })
    await expect(restore).toBeVisible()
    await restore.click()
    await expect.poll(() => focused(id)).toBe(docs)
    await search.clear()
    await expect(card.getByText('Rewind · 0')).toBeVisible()
    await expect(card.locator('.rewind button')).toHaveCount(0)
    await getTab(id, changed)
    await dash.evaluate((id) => chrome.tabs.remove(id), article)
    await expect(card.getByText('Rewind · 1')).toBeVisible()
    await dash.evaluate((id) => chrome.windows.remove(id), id)
    await expect(card.locator('.status')).toHaveText('frozen')
    await expect(card.locator('.last-tab')).toContainText('Stripe integration')
    await search.fill('webhooks')
    await expect(card.getByRole('button', { name: 'Restore Webhooks' })).toBeVisible()
    await card.screenshot({ path: info.outputPath('rewind.png') })
    await card.getByRole('button', { name: 'Restore Webhooks' }).click()
    await search.clear()
    await expect(card.locator('.metadata')).toContainText('3 tabs')
    await resume.click()
    const nextId = await continueTask()
    await expect.poll(() => focused(nextId)).toBe(docs)
    await dash.evaluate((id) => chrome.tabs.remove(id), await getTab(nextId, changed))
    await expect(card.getByText('Rewind · 1')).toBeVisible()
    await dash.getByRole('button', { name: 'Settings' }).click()
    dash.once('dialog', (dialog) => dialog.accept())
    await dash.getByLabel('Remember recently closed pages').click()
    await expect(dash.getByRole('status')).toContainText('Rewind disabled')
    await expect(dash.getByLabel('Remember recently closed pages')).not.toBeChecked()
    await dash.getByRole('button', { name: 'All workspaces' }).click()
    await dash.evaluate((id) => chrome.tabs.remove(id), await getTab(nextId, fees))
    await expect(card.locator('.metadata')).toContainText('1 tab')
    await expect(card.locator('.rewind')).toHaveCount(0)
  } finally {
    server.closeAllConnections()
    server.close()
    await ctx.close()
  }
})
