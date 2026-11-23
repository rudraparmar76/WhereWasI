import { test, expect, chromium } from '@playwright/test'
import path from 'node:path'

test('A failed freeze leaves the window intact, then 20 permitted URLs restore in order', async ({}, info) => {
  test.setTimeout(90000)
  const ext = path.resolve('dist')
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium', args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext],
  })
  try {
    const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker')
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    await ctx.route('https://study.example.test/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Study notes</title>' }))
    const urls = Array.from({ length: 20 }, (_, i) => 'https://study.example.test/chapter/' + (i + 1))
    for (const url of urls) {
      const page = await ctx.newPage()
      await page.goto(url)
    }
    const popup = await ctx.newPage()
    await popup.goto(origin + '/popup.html')
    await expect(popup.getByText(/20 eligible/)).toBeVisible()
    const cdp = await ctx.newCDPSession(popup)
    await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 })
    await popup.getByLabel('Workspace name').fill('Study session')
    await popup.getByLabel('Where you left off').fill('Recovery test '.repeat(1000))
    await popup.getByLabel('Close captured tabs').check()
    await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
    await expect(popup.getByRole('alert')).toBeVisible()
    expect(await worker.evaluate(async () => (await chrome.tabs.query({})).filter(t => t.url?.includes('study.example.test')).length)).toBe(20)
    const dash = await ctx.newPage()
    await dash.goto(origin + '/dashboard.html')
    await expect(dash.getByText('Freeze your first workspace', { exact: false })).toBeVisible()
    await cdp.send('Storage.overrideQuotaForOrigin', { origin })
    await popup.getByLabel('Where you left off').fill('Review chapter conclusions')
    const elapsed: number[] = []
    // Five independent saves from the same real window, measured after naming.
    await popup.getByLabel('Close captured tabs').uncheck()
    for (let i = 0; i < 5; i++) {
      await popup.getByLabel('Workspace name').fill('Study session ' + i)
      const start = Date.now()
      await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
      await expect(dash.getByRole('heading', { name: 'Study session ' + i })).toBeVisible()
      elapsed.push(Date.now() - start)
    }
    const median = [...elapsed].sort((a, b) => a - b)[2]
    expect(median).toBeLessThan(15000)
    await dash.getByRole('article').filter({ hasText: 'Study session 4' }).getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(dash.getByRole('status')).toContainText('Opened 20 · Reused 0 · Skipped 0 · Failed 0')
    await expect.poll(() => worker.evaluate(async () => {
      const windows = await chrome.windows.getAll({ populate: true })
      const destination = windows.find(w => w.tabs?.length === 20)
      return destination?.tabs?.map(tab => tab.pendingUrl || tab.url)
    })).toEqual(urls)
    console.log('Five freeze timings (ms):', elapsed.join(', '), 'median:', median, 'ordered URLs restored: 20/20')
  } finally { await ctx.close() }
})

