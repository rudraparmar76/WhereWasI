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

    await test.step('Mark the restored article done from its popup and verify the next resume', async () => {
      await toggle.click()
      await expect(toggle).toBeChecked()
      await dash.getByLabel('Resume destination').selectOption('new')
      await resume.click()
      await expect(dash.getByRole('status')).toContainText('1 from Read later')
      const [group] = await worker.evaluate(() =>
        chrome.tabGroups.query({ title: 'Read later', color: 'cyan' }),
      )
      const windowId = group.windowId
      const popupUrl = origin + '/popup.html?completion'
      await worker.evaluate(
        async ({ windowId, popupUrl, groupId }) => {
          const [tab] = await chrome.tabs.query({ groupId })
          await chrome.tabs.create({ windowId, url: popupUrl, active: false })
          await chrome.tabs.update(tab.id!, { active: true })
        },
        { windowId, popupUrl, groupId: group.id },
      )
      await expect.poll(() => ctx.pages().some((p) => p.url() === popupUrl)).toBe(true)
      const toolbar = ctx.pages().find((p) => p.url() === popupUrl)!
      // Opened as a background document for this test; reopen after activating the article.
      await toolbar.reload()
      const done = toolbar.getByRole('button', { name: 'Mark done' })
      await expect(toolbar.getByText('In Read later', { exact: true })).toBeVisible()
      await done.evaluate((button: HTMLButtonElement) => button.click())
      await expect(toolbar.getByRole('status')).toHaveText('Removed from Read later.')
      await expect(dash.getByText('Read later · 1')).toHaveCount(0)
      const remaining = await worker.evaluate(
        async (id) =>
          (await chrome.tabs.query({ windowId: id })).map((t) => ({
            url: t.url,
            group: t.groupId,
          })),
        windowId,
      )
      expect(remaining).toContainEqual({ url: guide, group: -1 })
      const workUrl = 'https://reading.example.test/notes'
      await worker.evaluate(
        ({ windowId, workUrl }) => chrome.tabs.create({ windowId, url: workUrl, active: false }),
        { windowId, workUrl },
      )
      await expect(dash.locator('.metadata')).toContainText('1 tab')
      await worker.evaluate((id) => chrome.windows.remove(id), windowId)
      await expect(dash.locator('.status')).toHaveText('frozen')
      await resume.click()
      await expect(dash.getByRole('status')).toContainText('Opened 1')
      await expect(dash.getByRole('status')).not.toContainText('from Read later')
      const restored = await worker.evaluate(async () => {
        const entry = Object.entries(await chrome.storage.session.get(null)).find(([k]) =>
          k.startsWith('autosave:'),
        )!
        const id = (entry[1] as { windowId: number }).windowId
        return (await chrome.tabs.query({ windowId: id })).map((t) => t.pendingUrl || t.url)
      })
      expect(restored).not.toContain(guide)
      await dash.reload()
      await dash.getByRole('button', { name: 'Read later', exact: true }).click()
      await expect(dash.locator('.later-row')).toHaveCount(0)
    })
  } finally {
    await ctx.close()
  }
})
