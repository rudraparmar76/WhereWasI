import { chromium, expect, test, type Locator, type Page } from '@playwright/test'
import path from 'node:path'
import { launch } from './extension'

async function checkToast(page: Page, role: 'alert' | 'status', screenshot?: string) {
  const toast = page.locator('.toast')
  await expect(toast.getByRole(role)).toBeVisible()
  const close = toast.getByRole('button', { name: 'Dismiss notification' })
  await expect(close).toBeInViewport()
  const layout = await toast.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const icon = element.querySelector('button')!.getBoundingClientRect()
    const text = element.querySelector('p')!.getBoundingClientRect()
    return {
      inset: box.right - icon.right,
      gap: icon.left - text.right,
      centered: Math.abs(icon.top + icon.height / 2 - box.top - box.height / 2),
      overflow: element.scrollWidth - element.clientWidth,
    }
  })
  expect(layout.inset).toBeGreaterThanOrEqual(0)
  expect(layout.inset).toBeLessThanOrEqual(10)
  expect(layout.gap).toBeGreaterThanOrEqual(10)
  expect(layout.centered).toBeLessThan(1)
  expect(layout.overflow).toBe(0)
  if (screenshot) await toast.screenshot({ path: screenshot, animations: 'disabled' })
  await close.click()
  await expect(toast).toBeHidden()
}

test('workspace buttons have room to wrap and all toast close buttons stay on the right', async ({}, info) => {
  test.setTimeout(60000)
  const { ctx, dashboard, base, open, freeze } = await launch(info, 'off')
  try {
    await ctx.route('https://docs.example.test/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Stripe documentation</title>' }))
    await open('https://docs.example.test/webhooks')
    await open('https://docs.example.test/checkout')
    const popup = await freeze('Stripe Payment Integration')
    await popup.setViewportSize({ width: 390, height: 540 })
    await checkToast(popup, 'status', info.outputPath('popup-toast.png'))

    const card = dashboard.getByRole('article')
    await card.getByRole('button', { name: 'Resume', exact: true }).click()
    await checkToast(dashboard, 'status', info.outputPath('dashboard-toast.png'))
    await expect(card.locator('.status')).toHaveText('active')
    for (const width of [1280, 360]) {
      await dashboard.setViewportSize({ width, height: 820 })
      const layout = await card.evaluate((element) => {
        const tracking = element.querySelector('.capture-summary')!
        const label = tracking.querySelector('strong')!.getBoundingClientRect()
        const pause = tracking.querySelector('button')!.getBoundingClientRect()
        const actions = element.querySelector('.card-footer > .actions')!
        const [first, second] = [...actions.querySelectorAll('button')].map((b) => b.getBoundingClientRect())
        return {
          below: actions.getBoundingClientRect().top - tracking.getBoundingClientRect().bottom,
          between: second.left - first.right,
          beside: pause.left - label.right,
        }
      })
      expect(layout.below).toBeGreaterThanOrEqual(12)
      expect(layout.between).toBeGreaterThanOrEqual(12)
      if (width === 1280) expect(layout.beside).toBeGreaterThanOrEqual(12)
      await expectFits(dashboard, card)
      await card.screenshot({ path: info.outputPath('actions-' + width + '.png') })
    }

    const panel = await open(base + '/panel.html')
    await panel.setViewportSize({ width: 280, height: 600 })
    await panel.getByRole('button', { name: 'Highlight selection' }).click()
    await checkToast(panel, 'alert', info.outputPath('panel-toast.png'))

    const welcome = await open(base + '/welcome.html')
    await welcome.setViewportSize({ width: 360, height: 700 })
    await welcome.getByRole('button', { name: 'Choose specific websites' }).click()
    await welcome.getByLabel('Website', { exact: true }).fill('javascript://bad')
    await welcome.getByRole('button', { name: 'Allow site', exact: true }).click()
    await checkToast(welcome, 'alert')
  } finally { await ctx.close() }
})

async function expectFits(page: Page, container: Locator) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0)
  const outside = await container.evaluate((element) => {
    const bounds = element.getBoundingClientRect()
    return Array.from(element.querySelectorAll('select, button, input, a, .url, .next, .note'))
      .filter((child) => child.getClientRects().length)
      .filter((child) =>
        Array.from(child.getClientRects()).some(
          (rect) => rect.left < bounds.left - 1 || rect.right > bounds.right + 1,
        ),
      )
      .map((child) => child.tagName + ' ' + child.textContent?.slice(0, 30))
  })
  expect(outside).toEqual([])
}

test('long workspace names, page titles and URLs fit each extension surface', async ({}, info) => {
  const extension = path.resolve('dist')
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  })
  try {
    const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    const name =
      'Payment research — comparing gateways, settlement schedules, refunds and international card fees'
    const token = 'long-reference-'.repeat(2) + 'a'.repeat(86)
    const title = 'Billing and payments platform for international companies · ' + token
    const url = 'https://example.test/docs/' + token
    await ctx.route('https://example.test/**', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<title>' + title + '</title>',
      }),
    )
    const article = await ctx.newPage()
    await article.goto(url)
    const popup = await ctx.newPage()
    await popup.goto(origin + '/popup.html')
    for (const workspace of [name, 'Compare providers', 'Research notes']) {
      await popup.getByLabel('Workspace name').fill(workspace)
      await popup.getByLabel('Where you left off').fill('Reviewed the pricing table')
      await popup.getByLabel('Next action').fill('Verify ' + token)
      await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
      await expect(popup.getByRole('status')).toContainText('Saved 1 tabs')
    }
    await article.bringToFront()
    await popup
      .getByRole('button', { name: 'Save this link for later' })
      .evaluate((button: HTMLButtonElement) => button.click())
    const assignment = popup.getByLabel('Workspace', { exact: true })
    await assignment.selectOption({ label: name })
    await expect(popup.locator('.capture-summary strong')).toHaveText(title)
    for (const width of [390, 320]) {
      await popup.setViewportSize({ width, height: 440 })
      await expectFits(popup, popup.locator('main'))
    }
    await popup.locator('main').screenshot({ path: info.outputPath('popup.png') })
    await popup.getByRole('button', { name: 'Save link', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved to Read later')

    const panel = await ctx.newPage()
    await panel.goto(origin + '/panel.html')
    const selector = panel.getByLabel('Workspace', { exact: true })
    await selector.selectOption({ label: 'Compare providers' })
    await expect(panel.getByRole('link', { name: title })).toBeVisible()
    await selector.selectOption({ label: name })
    for (const width of [400, 280]) {
      await panel.setViewportSize({ width, height: 480 })
      await expectFits(panel, panel.locator('main'))
      await selector.selectOption({ label: 'Compare providers' })
      await expectFits(panel, panel.locator('main'))
      await selector.selectOption({ label: name })
    }
    await panel.locator('main').screenshot({ path: info.outputPath('panel.png') })

    const dashboard = await ctx.newPage()
    await dashboard.goto(origin + '/dashboard.html')
    const card = dashboard
      .locator('.card')
      .filter({ has: dashboard.getByRole('heading', { name, exact: true }) })
    await card.getByText('Read later · 1').click()
    const reading = card.locator('.later-row')
    await expect(reading.getByRole('link')).toHaveText(title)
    for (const width of [1600, 1024, 360]) {
      await dashboard.setViewportSize({ width, height: 800 })
      await expectFits(dashboard, reading)
    }
    await dashboard.setViewportSize({ width: 1600, height: 900 })
    await card.screenshot({ path: info.outputPath('card.png') })
  } finally {
    await ctx.close()
  }
})
