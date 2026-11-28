import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test'
import path from 'node:path'
const extension = path.resolve('dist')
const site = 'https://payments.example.test/'
const launch = (profile: string) =>
  chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  })

async function setup(ctx: BrowserContext) {
  await ctx.route('https://**.example.test/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<title>' + new URL(r.request().url()).pathname.slice(1) + '</title>',
    }),
  )
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
  const root = 'chrome-extension://' + new URL(worker.url()).host
  const dash = await ctx.newPage()
  await dash.goto(root + '/dashboard.html')
  return { dash, root }
}
const openWindow = (p: Page, url: string) =>
  p.evaluate(async (url) => (await chrome.windows.create({ url })).id!, url)
const addTab = (p: Page, windowId: number, url: string) =>
  p.evaluate(async (args) => (await chrome.tabs.create({ ...args, active: false })).id!, {
    windowId,
    url,
  })
const closeWindow = (p: Page, id: number) => p.evaluate((id) => chrome.windows.remove(id), id)
const drafts = (p: Page) => p.getByRole('button', { name: 'Recent drafts', exact: true }).click()
const settings = (p: Page) => p.getByRole('button', { name: 'Settings', exact: true }).click()
const visibleUrls = (p: Page) => p.locator('article li .url').allTextContents()
async function toggle(p: Page, enabled: boolean) {
  await settings(p)
  await p.getByLabel('Keep drafts of new windows').click()
  await expect(p.getByRole('status')).toContainText(
    enabled ? 'Drafts enabled' : 'Draft capture stopped',
  )
}

test('unnamed payment research survives window close and restart, then becomes one selected workspace', async ({}, info) => {
  test.setTimeout(90000)
  const profile = info.outputPath('profile')
  let ctx = await launch(profile)
  try {
    let { dash } = await setup(ctx)
    await settings(dash)
    await expect(dash.getByLabel('Keep drafts of new windows')).not.toBeChecked()
    const old = await openWindow(dash, site + 'untracked')
    await drafts(dash)
    await expect(dash.getByText('No recent drafts.', { exact: false })).toBeVisible()
    await toggle(dash, true)
    await addTab(dash, old, site + 'still-untracked')
    await dash.getByLabel('Domain', { exact: true }).fill('blocked.example.test')
    await dash.getByRole('button', { name: 'Add exclusion' }).click()
    await expect(dash.getByLabel('Keep drafts of new windows')).toBeChecked()
    await drafts(dash)
    const win = await openWindow(dash, site + 'stripe')
    await expect.poll(() => visibleUrls(dash)).toEqual([site + 'stripe'])
    const copy = await addTab(dash, win, site + 'stripe')
    await addTab(dash, win, site + 'razorpay')
    const temp = await addTab(dash, win, site + 'temporary')
    await expect.poll(() => visibleUrls(dash)).toContain(site + 'temporary')
    await dash.evaluate((id) => chrome.tabs.remove(id), temp)
    await expect.poll(() => visibleUrls(dash)).not.toContain(site + 'temporary')
    const cash = await addTab(dash, win, site + 'cashfree')
    await addTab(dash, win, 'https://blocked.example.test/private')
    await expect
      .poll(() => visibleUrls(dash))
      .toEqual(['stripe', 'razorpay', 'cashfree'].map((x) => site + x))
    await dash.evaluate((id) => chrome.tabs.remove(id), copy)
    await dash.evaluate(({ id, url }) => chrome.tabs.update(id, { url }), {
      id: cash,
      url: site + 'refunds',
    })
    await expect
      .poll(() => visibleUrls(dash))
      .toEqual(['stripe', 'razorpay', 'refunds'].map((x) => site + x))
    await dash.evaluate((id) => chrome.tabs.move(id, { index: 0 }), cash)
    await expect
      .poll(() => visibleUrls(dash))
      .toEqual(['refunds', 'stripe', 'razorpay'].map((x) => site + x))
    await closeWindow(dash, win)
    await ctx.close()
    ctx = await launch(profile)
    dash = (await setup(ctx)).dash
    await drafts(dash)
    await expect
      .poll(() => visibleUrls(dash))
      .toEqual(['refunds', 'stripe', 'razorpay'].map((x) => site + x))
    await dash.getByRole('button', { name: 'Resume draft' }).click()
    await expect(dash.getByRole('status')).toHaveText('Draft resumed.')
    await expect(dash.getByRole('article')).toHaveCount(1)
    await dash.getByRole('button', { name: 'Save as workspace' }).click()
    await dash.getByLabel('Workspace name').fill('Researching payment gateways')
    await dash.getByLabel('Next action').fill('Compare refund fees')
    await dash.getByRole('checkbox', { name: /razorpay/ }).uncheck()
    await dash.getByRole('button', { name: 'Save workspace', exact: true }).click()
    const workspace = dash.getByRole('article').filter({ hasText: 'Researching payment gateways' })
    await expect(workspace.locator('.status')).toHaveText('frozen')
    await expect(workspace).toContainText('Compare refund fees')
    await workspace.getByText('View tabs', { exact: true }).click()
    expect(
      await workspace
        .locator('li a')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
    ).toEqual([site + 'refunds', site + 'stripe'])
    await workspace.getByRole('button', { name: 'Resume', exact: true }).click()
    await dash.getByRole('button', { name: 'Active', exact: true }).click()
    await expect(workspace.locator('.status')).toHaveText('active')
    await drafts(dash)
    await expect(dash.getByText('No recent drafts.', { exact: false })).toBeVisible()
  } finally {
    await ctx.close()
  }
})

test('pause, discard, disable, erase and expire drafts without collecting earlier windows', async ({}, info) => {
  const ctx = await launch(info.outputPath('profile'))
  try {
    const { dash, root } = await setup(ctx)
    await toggle(dash, true)
    await drafts(dash)
    const w = await openWindow(dash, site + 'keep')
    await expect.poll(() => visibleUrls(dash)).toEqual([site + 'keep'])
    const w2 = await openWindow(dash, site + 'keep')
    await addTab(dash, w2, site + 'other')
    await expect(dash.getByRole('article')).toHaveCount(2)
    const id = await addTab(dash, w, root + '/popup.html')
    await expect.poll(() => ctx.pages().some((p) => p.url() === root + '/popup.html')).toBe(true)
    const popup = ctx.pages().find((p) => p.url() === root + '/popup.html')!
    await popup.getByRole('button', { name: 'Pause for this window' }).click()
    await expect(popup.getByRole('status')).toContainText('Paused for this window')
    await addTab(dash, w, site + 'paused')
    await dash.evaluate((id) => chrome.tabs.remove(id), id)
    await dash
      .getByRole('article')
      .filter({ hasText: site + 'other' })
      .getByRole('button', { name: 'Discard' })
      .click()
    await addTab(dash, w2, site + 'discarded')
    const live = await openWindow(dash, site + 'before-disable')
    await expect(
      dash.getByRole('article').filter({ hasText: site + 'before-disable' }),
    ).toBeVisible()
    await toggle(dash, false)
    await addTab(dash, live, site + 'after-disable')
    const off = await openWindow(dash, site + 'off')
    await closeWindow(dash, off)
    await drafts(dash)
    await expect
      .poll(async () => (await visibleUrls(dash)).sort())
      .toEqual([site + 'before-disable', site + 'keep'])
    // Age the fixture, then ask Chrome to fire the real retention alarm.
    await dash.evaluate(async () => {
      const conn = await new Promise<IDBDatabase>((ok, fail) => {
        const r = indexedDB.open('wherewasi')
        r.onsuccess = () => ok(r.result)
        r.onerror = () => fail(r.error)
      })
      const tx = conn.transaction('drafts', 'readwrite')
      const store = tx.objectStore('drafts')
      const req = store.openCursor()
      req.onsuccess = () => {
        const c = req.result
        if (c) {
          c.update({ ...c.value, updatedAt: Date.now() - 8 * 86400000 })
          c.continue()
        }
      }
      await new Promise<void>((ok, fail) => {
        tx.oncomplete = () => ok()
        tx.onerror = () => fail(tx.error)
      })
      conn.close()
      await chrome.alarms.create('wherewasi-draft-expiry', { when: Date.now() + 100 })
    })
    await expect
      .poll(() =>
        dash.evaluate(async () => {
          const conn = await new Promise<IDBDatabase>((ok) => {
            const r = indexedDB.open('wherewasi')
            r.onsuccess = () => ok(r.result)
          })
          const r = conn.transaction('drafts').objectStore('drafts').count()
          const count = await new Promise<number>((ok) => {
            r.onsuccess = () => ok(r.result)
          })
          conn.close()
          return count
        }),
      )
      .toBe(0)
    await toggle(dash, true)
    await openWindow(dash, site + 'erase')
    await drafts(dash)
    await expect.poll(() => visibleUrls(dash)).toEqual([site + 'erase'])
    await settings(dash)
    await dash.getByRole('button', { name: 'Erase existing drafts' }).click()
    await dash.getByRole('button', { name: 'Confirm erase drafts' }).click()
    await expect(dash.getByRole('status')).toContainText('Drafts erased')
    await drafts(dash)
    await expect(dash.getByRole('article')).toHaveCount(0)
  } finally {
    await ctx.close()
  }
})

test('a storage failure rolls back conversion and leaves the original draft usable', async ({}, info) => {
  const ctx = await launch(info.outputPath('profile'))
  try {
    const { dash } = await setup(ctx)
    await toggle(dash, true)
    const windowId = await openWindow(dash, site + 'saved-page')
    await drafts(dash)
    await expect.poll(() => visibleUrls(dash)).toEqual([site + 'saved-page'])
    await closeWindow(dash, windowId)
    await dash.getByRole('button', { name: 'Save as workspace' }).click()
    await dash.getByLabel('Workspace name').fill('Rollback fixture')
    // Fail the actual tab insert after the workspace insert in the same real IDB transaction.
    await ctx.serviceWorkers()[0].evaluate(() => {
      const add = IDBObjectStore.prototype.add
      IDBObjectStore.prototype.add = function (...args: Parameters<typeof add>) {
        if (this.name === 'tabs') {
          IDBObjectStore.prototype.add = add
          this.transaction.abort()
          throw new DOMException('Injected tab write failure', 'AbortError')
        }
        return add.apply(this, args)
      }
    })
    await dash.getByRole('button', { name: 'Save workspace', exact: true }).click()
    await expect(dash.getByRole('alert')).toBeVisible()
    await dash.getByRole('button', { name: 'Frozen', exact: true }).click()
    await expect(dash.getByRole('article')).toHaveCount(0)
    await drafts(dash)
    await expect.poll(() => visibleUrls(dash)).toEqual([site + 'saved-page'])
  } finally {
    await ctx.close()
  }
})
