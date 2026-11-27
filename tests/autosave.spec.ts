import { chromium, expect, test } from '@playwright/test'
import path from 'node:path'

test('dedicated workspaces mirror unique tabs and freeze independently', async ({}, info) => {
  test.setTimeout(90000)
  const extension = path.resolve('dist')
  const profile = info.outputPath('profile')
  const launch = () =>
    chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    })
  let ctx = await launch()
  try {
    const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    const site = 'https://fixture.example.test/'
    await ctx.route('https://**.example.test/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<title>Workspace fixture</title>',
      }),
    )
    const article = await ctx.newPage()
    await article.goto(site + 'a')
    const popup = await ctx.newPage()
    await popup.goto(origin + '/popup.html')
    for (const name of ['Test', 'Researching payment Gateways']) {
      await popup.getByLabel('Workspace name').fill(name)
      await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
      await expect(popup.getByRole('button', { name: 'Resume ' + name, exact: true })).toBeVisible()
    }
    const dash = await ctx.newPage()
    await dash.goto(origin + '/dashboard.html')
    await dash.getByRole('button', { name: 'Settings', exact: true }).click()
    await dash.getByLabel('Domain', { exact: true }).fill('blocked.example.test')
    await dash.getByRole('button', { name: 'Add exclusion' }).click()
    await expect(dash.getByRole('status')).toContainText('Exclusion saved')
    await dash.getByRole('button', { name: 'All workspaces' }).click()
    const card = (name: string) =>
      dash.getByRole('article').filter({ has: dash.getByRole('heading', { name, exact: true }) })
    const first = card('Test'),
      second = card('Researching payment Gateways')
    for (const [name, element] of [
      ['Test', first],
      ['Researching payment Gateways', second],
    ] as const) {
      await element.getByRole('button', { name: 'Resume', exact: true }).click()
      await expect(element.locator('.status')).toHaveText('active')
      await element.getByText('View tabs', { exact: true }).click()
      await expect(element.getByRole('link')).toHaveCount(1)
      await expect(element.getByRole('heading', { name, exact: true })).toBeVisible()
    }
    const windowId = await dash.evaluate(async () => (await chrome.windows.getLastFocused()).id!)
    const saved = () =>
      second
        .locator('.tab-list a')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    const openTab = (url: string) =>
      dash.evaluate(
        async (args) =>
          (await chrome.tabs.create({ windowId: args.windowId, url: args.url, active: false })).id!,
        { windowId, url },
      )
    const removeTab = (id: number) => dash.evaluate((id) => chrome.tabs.remove(id), id)
    const b = await openTab(site + 'b')
    await expect.poll(saved).toEqual([site + 'a', site + 'b'])
    const duplicate = await openTab(site + 'b')
    await removeTab(b)
    await expect.poll(saved).toEqual([site + 'a', site + 'b'])
    await removeTab(duplicate)
    await expect.poll(saved).toEqual([site + 'a'])
    await second.getByRole('button', { name: 'Undo tab removal' }).click()
    await expect.poll(saved).toEqual([site + 'a', site + 'b'])
    const bAgain = await dash.evaluate(
      async (windowId) =>
        (await chrome.tabs.query({ windowId })).find((t) =>
          (t.pendingUrl || t.url)?.endsWith('/b'),
        )!.id!,
      windowId,
    )
    await dash.evaluate(({ id, url }) => chrome.tabs.update(id, { url }), {
      id: bAgain,
      url: site + 'c',
    })
    await expect.poll(saved).toEqual([site + 'a', site + 'c'])
    await openTab('https://blocked.example.test/private')
    await dash.evaluate((id) => chrome.tabs.move(id, { index: 0 }), bAgain)
    await expect.poll(saved).toEqual([site + 'c', site + 'a'])
    await expect(first.locator('.tab-list a')).toHaveCount(1)
    await dash.evaluate((id) => chrome.windows.remove(id), windowId)
    await expect(second.locator('.status')).toHaveText('frozen')
    await expect(first.locator('.status')).toHaveText('active')
    expect(await saved()).toEqual([site + 'c', site + 'a'])
    await second.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(second.locator('.status')).toHaveText('active')
    await second.getByRole('button', { name: 'Pause auto-save' }).click()
    await expect(second.locator('.status')).toHaveText('frozen')
    await expect(first.locator('.status')).toHaveText('active')
    await second.getByRole('button', { name: 'Resume', exact: true }).click()
    await second.getByRole('button', { name: 'Finish workspace' }).click()
    await expect(second).toHaveCount(0)
    await dash.getByRole('button', { name: 'Archived', exact: true }).click()
    await expect(second.locator('.status')).toHaveText('archived')
    // Browser restart clears live session bindings, preserving the active workspace's last list.
    await ctx.close()
    ctx = await launch()
    const recovered = await ctx.newPage()
    await recovered.goto(origin + '/dashboard.html')
    const task = recovered
      .getByRole('article')
      .filter({ has: recovered.getByRole('heading', { name: 'Test', exact: true }) })
    await expect(task.locator('.status')).toHaveText('frozen')
    await expect(task.locator('.metadata')).toContainText('1 tab')
  } finally {
    await ctx.close()
  }
})
