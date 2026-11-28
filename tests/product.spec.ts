import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test'
import path from 'node:path'
import fs from 'node:fs/promises'

const extension = path.resolve('dist')
test('Freeze, resume, manage, recover, and use the side panel', async ({}, info) => {
  test.setTimeout(120000)
  const profile = info.outputPath('profile')
  let ctx: BrowserContext
  let worker: Worker
  let base: string
  async function launch() {
    ctx = await chromium.launchPersistentContext(profile, {
      channel: 'chromium', headless: true,
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    })
    ctx.setDefaultTimeout(8000)
    worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker')
    base = 'chrome-extension://' + new URL(worker.url()).host
    await ctx.route('https://*.example.test/**', route => route.fulfill({
      contentType: 'text/html', body: '<title>Research article</title><input value="private-form-fixture">',
    }))
  }
  async function pageAt(url: string) {
    const p = await ctx.newPage()
    await p.goto(url)
    return p
  }
  const a = 'https://docs.example.test/one'
  const b = 'https://docs.example.test/two'
  let dash: Page
  let popup: Page
  await launch()
  try {
    await test.step('Phase 1 — freeze and restore real tabs, including duplicate suppression', async () => {
      await pageAt(a)
      await pageAt(b)
      await pageAt(a)
      await pageAt('https://docs.example.test/unsafe?access_token=private-token-fixture')
      popup = await pageAt(base + '/popup.html')
      await expect(popup.getByText(/3 eligible/)).toBeVisible()
      await expect(popup.getByLabel('Workspace name')).toHaveValue('')
      await popup.getByLabel('Workspace name').fill('Research task')
      await popup.getByLabel('Where you left off').fill('Compared references')
      await popup.getByLabel('Next action').fill('Review findings')
      await popup.getByRole('button', { name: 'Freeze workspace' }).click()
      await expect(popup.getByRole('status')).toContainText('Saved 2 tabs')
      dash = await pageAt(base + '/dashboard.html')
      await expect(dash.getByRole('heading', { name: 'Research task' })).toBeVisible()
      await dash.getByLabel('Resume destination').selectOption('current')
      await dash.getByRole('button', { name: 'Resume', exact: true }).click()
      await expect(dash.getByRole('status')).toContainText('Opened 0 · Reused 2 · Skipped 0 · Failed 0')
      async function followReminder() {
        await expect.poll(() => ctx.pages().some(p => p.url().includes('/reminder.html?'))).toBe(true)
        const reminder = ctx.pages().find(p => p.url().includes('/reminder.html?'))!
        await expect(reminder.getByRole('heading', { name: 'Research task' })).toBeVisible()
        await expect(reminder.getByText('Review findings')).toBeVisible()
        await reminder.getByRole('button', { name: 'Continue to task' }).click()
        await expect.poll(() => reminder.isClosed()).toBe(true)
      }
      await followReminder()
      await dash.getByLabel('Resume destination').selectOption('new')
      await dash.getByRole('button', { name: 'Resume', exact: true }).click()
      await expect(dash.getByRole('status')).toContainText('Opened 2 · Reused 0')
      await followReminder()
      await expect.poll(() => worker.evaluate(async () => (await chrome.windows.getAll({ populate: true })).some(w =>
        JSON.stringify(w.tabs?.map(t => t.pendingUrl ?? t.url)) === JSON.stringify(['https://docs.example.test/one','https://docs.example.test/two'])))).toBe(true)
    })
    await test.step('Phase 2 — edit, search, archive, exclude, save a reading link, and export', async () => {
      await dash.bringToFront()
      await dash.getByLabel('Search library').fill('references')
      await expect(dash.getByRole('article')).toHaveCount(1)
      await dash.getByLabel('Search library').fill('no-match')
      await expect(dash.getByRole('article')).toHaveCount(0)
      await dash.getByLabel('Search library').fill('docs.example.test')
      await dash.getByRole('button', { name: 'Pause auto-save' }).click()
      await dash.getByRole('button', { name: 'Edit', exact: true }).click()
      await dash.getByLabel('Workspace name').fill('Revised research')
      await dash.getByRole('button', { name: 'Save changes' }).click()
      await dash.getByLabel('Tab URL').fill('https://docs.example.test/three')
      await dash.getByRole('button', { name: 'Append tab' }).click()
      await dash.locator('li').filter({ has: dash.locator('a[href="https://docs.example.test/three"]') }).getByRole('button').click()
      await dash.getByRole('button', { name: 'Archive', exact: true }).click()
      await dash.getByRole('button', { name: 'Archived', exact: true }).click()
      await dash.getByRole('button', { name: 'Unarchive' }).click()
      await dash.getByRole('button', { name: 'Settings', exact: true }).click()
      await dash.getByLabel('Domain', { exact: true }).fill('blocked.example.test')
      await dash.getByRole('button', { name: 'Add exclusion' }).click()
      await pageAt('https://sub.blocked.example.test/secret')
      await popup.reload()
      await popup.getByRole('button',{name:'Freeze a new task'}).click()
      await expect(popup.getByText(/3 eligible/)).toBeVisible()
      // Keep a normal page active while driving the extension popup document.
      const article = ctx.pages().find(p => p.url() === a)!
      await article.bringToFront()
      await popup.getByRole('button', { name: 'Save this link for later' }).evaluate((button: HTMLButtonElement) => button.click())
      await expect(popup.locator('.url')).toHaveText(a)
      await popup.getByLabel('Workspace', { exact: true }).selectOption({ label: 'Revised research' })
      await popup.getByRole('button', { name: 'Save link', exact: true }).click()
      await expect(popup.getByRole('status')).toHaveText('Saved to Read later.')
      await dash.getByRole('button', { name: 'Read later', exact: true }).click()
      await dash.getByRole('button', { name: 'Mark read' }).click()
      await expect(dash.getByRole('button', { name: 'Mark unread' })).toBeVisible()
      await dash.getByRole('button', { name: 'Settings' }).click()
      const download = dash.waitForEvent('download')
      await dash.getByRole('button', { name: 'Export JSON' }).click()
      const content = await fs.readFile((await (await download).path())!, 'utf8')
      expect(content).not.toMatch(/private-form-fixture|private-token-fixture/)
      expect(JSON.parse(content).tabs.map((tab: {url: string}) => tab.url)).toEqual([b])
      expect(JSON.parse(content).readLater).toHaveLength(1)
    })
    await test.step('Phase 2 — opt-in closure and restart recovery', async () => {
      await popup.bringToFront()
      await popup.reload()
      await popup.getByRole('button',{name:'Freeze a new task'}).click()
      await popup.getByLabel('Workspace name').fill('Close and recover')
      await popup.getByLabel('Close captured tabs').check()
      await popup.getByRole('button', { name: 'Freeze workspace' }).click()
      await expect(popup.getByRole('heading', { name: 'Close and recover saved' })).toBeVisible()
      expect(await popup.evaluate(async () => (await chrome.tabs.query({currentWindow:true})).filter(t => t.url?.includes('docs.example.test') && !t.url.includes('access_token')).length)).toBe(3)
      await popup.getByRole('button', {name:'Close saved tabs'}).click()
      await expect(popup.getByRole('status')).toContainText('Closed 3')
      await ctx.close()
      await launch()
      dash = await pageAt(base + '/dashboard.html')
      await expect(dash.getByRole('heading', { name: 'Close and recover' })).toBeVisible()
      await expect(dash.getByRole('heading', { name: 'Revised research' })).toBeVisible()
    })
    await test.step('Phase 3 — panel context, registered shortcut, and data deletion', async () => {
      const panel = await pageAt(base + '/panel.html')
      await panel.getByLabel('Workspace').selectOption({ label: 'Revised research' })
      await expect(panel.getByText('Review findings')).toBeVisible()
      await panel.getByRole('button', { name: 'Resume', exact: true }).click()
      await expect(panel.getByRole('status')).toContainText('Failed 0')
      expect(await worker.evaluate(async () => (await chrome.commands.getAll()).map(c => c.name))).toContain('_execute_action')
      expect(await worker.evaluate(async () => (await chrome.sidePanel.getOptions({})).path)).toBe('panel.html')
      await dash.getByRole('article').filter({ hasText: 'Revised research' }).getByRole('button', { name: 'Delete', exact: true }).click()
      await dash.getByRole('button', { name: 'Confirm delete', exact: true }).click()
      await dash.getByRole('button', { name: 'Read later', exact: true }).click()
      await expect(dash.getByLabel('Workspace', { exact: true })).toHaveValue('')
      await dash.getByRole('button', { name: 'Settings' }).click()
      await dash.getByRole('button', { name: 'Delete all data' }).click()
      await dash.getByRole('button', { name: 'Confirm delete all' }).click()
      await dash.getByRole('button', { name: 'All workspaces' }).click()
      await expect(dash.getByRole('article')).toHaveCount(0)
    })
  } finally { await ctx!.close() }
})

