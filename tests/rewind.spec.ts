import { expect, test } from '@playwright/test'
import { launch } from './extension'

test('Rewind stays discoverable when empty on the dashboard and narrow side panel', async ({}, info) => {
  test.setTimeout(90000)
  const { ctx, dashboard, base, open, freeze } = await launch(info, 'off')
  try {
    const docs = 'https://stripe.example.test/docs'
    const fees = 'https://stripe.example.test/pricing'
    await ctx.route('https://stripe.example.test/**', (route) => route.fulfill({
      contentType: 'text/html',
      body: route.request().url() === fees ? '<title>Stripe fees</title>' : '<title>Stripe documentation</title>',
    }))
    const first = await open(docs)
    const second = await open(fees)
    await freeze('Stripe research')
    await first.close()
    await second.close()
    const panel = await open(base + '/panel.html')
    await panel.setViewportSize({ width: 280, height: 640 })
    const card = dashboard.getByRole('article')
    const views = [card.locator('.rewind'), panel.locator('.rewind')]
    const empty = async () => {
      for (const view of views) {
        await expect(view.locator('summary')).toHaveText('Rewind · 0')
        await expect(view.locator('summary')).toBeVisible()
        await expect(view.locator('button, ul')).toHaveCount(0)
      }
    }
    await empty()
    for (const view of views) {
      await expect(view).toHaveJSProperty('open', false)
      await view.locator('summary').click()
      await expect(view.locator('small')).toContainText('while auto-save is on')
      await expect(view.locator('small')).toBeVisible()
    }
    expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBe(280)
    await card.screenshot({ path: info.outputPath('empty-rewind.png') })
    await panel.screenshot({ path: info.outputPath('panel-rewind.png'), fullPage: true })
    await card.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(card.locator('.status')).toHaveText('active')
    await empty()
    const pricingPage = () => ctx.pages().find((page) => page.url() === fees)
    const closePricing = async () => {
      await expect.poll(() => !!pricingPage()).toBe(true)
      await pricingPage()!.close()
      for (const view of views) {
        await expect(view.locator('summary')).toHaveText('Rewind · 1')
        await expect(view.getByRole('button', { name: 'Restore Stripe fees' })).toBeVisible()
      }
    }
    await closePricing()
    await views[1].getByRole('button', { name: 'Restore Stripe fees' }).click()
    await expect.poll(() => !!pricingPage()).toBe(true)
    await empty()
    await closePricing()
    dashboard.once('dialog', (dialog) => dialog.accept())
    await views[0].getByRole('button', { name: 'Clear Rewind' }).click()
    await empty()
    await dashboard.reload()
    await panel.reload()
    await empty()
    await dashboard.getByRole('button', { name: 'Settings' }).click()
    const toggle = dashboard.getByLabel('Remember recently closed pages')
    dashboard.once('dialog', (dialog) => dialog.accept())
    await toggle.click()
    await expect(toggle).not.toBeChecked()
    await expect(views[1]).toHaveCount(0)
    await toggle.click()
    await expect(toggle).toBeChecked()
    await dashboard.getByRole('button', { name: 'All workspaces' }).click()
    await empty()
  } finally {
    await ctx.close()
  }
})
