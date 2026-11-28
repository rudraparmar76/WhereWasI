import { chromium, expect, test } from '@playwright/test'
import path from 'node:path'

test('move duplicate tabs to workspace reading, then reopen once without capturing them again', async ({}, info) => {
  test.setTimeout(90000)
  const extension = path.resolve('dist')
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  })
  try {
    const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    const site = 'https://payments.example.test/'
    const docs = site + 'docs',
      guide = site + 'fees'
    await ctx.route(site + '**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Payment research</title>' }),
    )
    for (const url of [docs, guide]) {
      const page = await ctx.newPage()
      await page.goto(url)
    }
    const popup = await ctx.newPage()
    await popup.goto(origin + '/popup.html')
    for (const name of ['Other project', 'Payment Gateways']) {
      await popup.getByLabel('Workspace name').fill(name)
      await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
      await expect(popup.getByRole('status')).toContainText('Saved 2 tabs')
    }
    const dash = await ctx.newPage()
    await dash.goto(origin + '/dashboard.html')
    const card = dash
      .locator('.card')
      .filter({ has: dash.getByRole('heading', { name: 'Payment Gateways', exact: true }) })
    const other = dash
      .locator('.card')
      .filter({ has: dash.getByRole('heading', { name: 'Other project', exact: true }) })
    const resume = async () => {
      await card.getByRole('button', { name: 'Resume', exact: true }).click()
      await expect(card.locator('.status')).toHaveText('active')
      return await worker.evaluate(async () => {
        const entries = await chrome.storage.session.get(null)
        return (
          Object.entries(entries).find(([key]) => key.startsWith('autosave:'))![1] as {
            windowId: number
          }
        ).windowId
      })
    }
    const close = async (windowId: number) => {
      await worker.evaluate((id) => chrome.windows.remove(id), windowId)
      await expect(card.locator('.status')).toHaveText('frozen')
    }
    const tabs = (windowId: number) =>
      worker.evaluate(
        async (id) =>
          (await chrome.tabs.query({ windowId: id })).map((tab) => ({
            url: tab.pendingUrl || tab.url,
            active: tab.active,
          })),
        windowId,
      )
    const firstWindow = await resume()
    const popupUrl = origin + '/popup.html?reading'
    await worker.evaluate(
      async ({ windowId, url, guide }) => {
        await chrome.tabs.create({ windowId, url, active: false })
        await chrome.tabs.create({ windowId, url: guide, active: true })
      },
      { windowId: firstWindow, url: popupUrl, guide },
    )
    await expect.poll(() => ctx.pages().some((p) => p.url() === popupUrl)).toBe(true)
    const form = ctx.pages().find((p) => p.url() === popupUrl)!
    // Chrome may report an empty URL while the newly created tab is opening.
    await expect
      .poll(() =>
        form.evaluate(async () => {
          const [tab] = await chrome.tabs.query({ currentWindow: true, active: true })
          return tab?.status === 'complete' ? tab.url : undefined
        }),
      )
      .toBe(guide)
    await form
      .getByRole('button', { name: 'Save this link for later' })
      .evaluate((button: HTMLButtonElement) => button.click())
    await expect(form.locator('.url')).toHaveText(guide)
    const assignment = form.getByLabel('Workspace', { exact: true })
    await expect(assignment.locator('option:checked')).toHaveText('Payment Gateways')
    const saved = form.getByRole('button', { name: 'Save link', exact: true })
    const once = 'Open on next resume'
    await expect(form.getByLabel(once)).not.toBeChecked()
    await assignment.selectOption('')
    await saved.click()
    await expect(form.getByRole('status')).toContainText('Saved to Read later')
    await expect(card.locator('.metadata')).toContainText('2 tabs')
    await assignment.selectOption({ label: 'Payment Gateways' })
    await saved.click()
    await expect(card.locator('.metadata')).toContainText('1 tab')
    await saved.click()
    await expect(card.getByText('Read later · 1')).toBeVisible()
    await expect(other.locator('.metadata')).toContainText('2 tabs')
    expect((await tabs(firstWindow)).filter((t) => t.url === guide)).toHaveLength(2)
    // A fresh tab event must not restore either copy to the working list.
    await worker.evaluate(async (id) => {
      await chrome.tabs.create({
        windowId: id,
        url: 'https://payments.example.test/sheet',
        active: false,
      })
    }, firstWindow)
    await expect(card.locator('.metadata')).toContainText('2 tabs')
    await close(firstWindow)
    const ordinary = await resume()
    await expect
      .poll(async () => (await tabs(ordinary)).map((t) => t.url))
      .toEqual([docs, site + 'sheet'])
    await close(ordinary)

    await card.getByText('Read later · 1').click()
    const toggle = card.getByRole('checkbox', { name: once })
    await toggle.click()
    await expect(toggle).toBeChecked()
    const oneTime = await resume()
    await expect
      .poll(() =>
        worker.evaluate(
          async (id) =>
            (await chrome.tabGroups.query({ windowId: id })).map((g) => [g.title, g.color]),
          oneTime,
        ),
      )
      .toEqual([['Read later', 'cyan']])
    await expect
      .poll(() => tabs(oneTime))
      .toEqual([
        { url: docs, active: true },
        { url: site + 'sheet', active: false },
        { url: guide, active: false },
      ])
    await expect(toggle).not.toBeChecked()
    await expect(card.locator('.metadata')).toContainText('2 tabs')
    await close(oneTime)
    const again = await resume()
    await expect
      .poll(async () => (await tabs(again)).map((t) => t.url))
      .toEqual([docs, site + 'sheet'])
    await close(again)

    // A reused reading tab keeps a group the user created, even when it has the same name.
    const userGroup = await dash.evaluate(async (guide) => {
      const tab = (await chrome.tabs.query({ currentWindow: true })).find((t) => t.url === guide)!
      const id = await chrome.tabs.group({ tabIds: tab.id! })
      await chrome.tabGroups.update(id, { title: 'Read later', color: 'yellow' })
      return id
    }, guide)
    await dash.getByLabel('Resume destination').selectOption('current')
    await toggle.click()
    await expect(toggle).toBeChecked()
    await card.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(dash.getByRole('status')).toContainText('Opened 1 · Reused 2')
    await expect(toggle).not.toBeChecked()
    const original = await dash.evaluate(async () => (await chrome.windows.getCurrent()).id!)
    expect((await tabs(original)).filter((t) => t.url === guide)).toHaveLength(1)

    const preserved = await dash.evaluate(
      async ({ id, guide }) => ({
        color: (await chrome.tabGroups.get(id)).color,
        urls: (await chrome.tabs.query({ groupId: id })).map((tab) => tab.url).includes(guide),
      }),
      { id: userGroup, guide },
    )
    expect(preserved).toEqual({ color: 'yellow', urls: true })

    // A page that becomes excluded cannot consume the one-time request.
    await toggle.click()
    await expect(toggle).toBeChecked()
    await dash.getByRole('button', { name: 'Settings', exact: true }).click()
    await dash.getByLabel('Domain', { exact: true }).fill('payments.example.test')
    await dash.getByRole('button', { name: 'Add exclusion' }).click()
    await expect(dash.getByRole('status')).toContainText('Exclusion saved')
    await dash.getByRole('button', { name: 'All workspaces' }).click()
    await card.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(dash.getByRole('alert')).toContainText('no eligible URLs')
    await card.getByText('Read later · 1').click()
    await expect(toggle).toBeChecked()
    await card.getByRole('button', { name: 'Mark done' }).click()
    await expect(dash.getByRole('status')).toHaveText('Removed from Read later.')
    expect((await dash.evaluate((id) => chrome.tabGroups.get(id), userGroup)).title).toBe(
      'Read later',
    )
    await dash.getByRole('button', { name: 'Read later', exact: true }).click()
    await expect(dash.locator('.later-row')).toHaveCount(1)
    await expect(dash.getByLabel('Workspace', { exact: true })).toHaveValue('')
  } finally {
    await ctx.close()
  }
})
