import { expect, test, type Page, type TestInfo } from '@playwright/test'
import fs from 'node:fs/promises'
import { createServer } from 'node:http'
import { launch } from './extension'

test.setTimeout(90000)
let url: string
let bodyText: string
const server = createServer((_request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
  response.end(bodyText)
})
test.beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing fixture server')
  url = 'http://127.0.0.1:' + address.port + '/webhooks'
})
test.afterAll(() => { server.closeAllConnections(); server.close() })
const quote = 'Verify the signature before fulfilling an order.'
const note = 'Use rawBody in the payments route'
const article = '<title>Payment webhooks | Stripe</title><style>body{font:22px Arial;margin:50px;height:4600px}</style>' +
  '<div contenteditable="true" id="private">never-export-this</div><div style="height:1750px"></div>' +
  '<p id="passage">Verify the <b>signature</b> before fulfilling an order.</p>'
const clickInBackground = async (panel: Page, name: string) =>
  panel.getByRole('button', { name, exact: true }).evaluate((b: HTMLButtonElement) => b.click())
async function select(page: Page, selector = '#passage') {
  await page.bringToFront()
  await page.locator(selector).evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
  })
}
async function marks(page: Page) {
  return page.evaluate(() => Array.from(CSS.highlights.get('wherewasi-passage') ?? [])
    .map((range) => [(range as Range).toString(), (range.startContainer.parentElement?.closest('p')?.id)]))
}
async function start(info: TestInfo, approval: 'fixture' | 'off' | 'optional' = 'fixture', body = article) {
  const browser = await launch(info, approval)
  const { open, base, freeze } = browser
  bodyText = body
  const page = await open(url)
  await page.evaluate(() => scrollTo(0, 1550))
  await freeze('Payments integration')
  const panel = await open(base + '/panel.html')
  await panel.setViewportSize({ width: 330, height: 780 })
  return { ...browser, page, panel }
}
async function save(page: Page, panel: Page, selector = '#passage') {
  await select(page, selector)
  await clickInBackground(panel, 'Highlight selection')
  await expect(panel.locator('form blockquote')).toHaveText(quote)
  await panel.getByLabel('Note (optional)').fill(note)
  await panel.getByRole('button', { name: 'Save highlight' }).click()
  await expect(panel.getByRole('status')).toHaveText('Highlight saved.')
}

test('Payments research · select across elements, find, edit, restart, resume, hover, jump and remove', async ({}, info) => {
  const { ctx, page, panel, dashboard } = await start(info)
  try {
    await save(page, panel)
    await expect.poll(() => marks(page)).toEqual([[quote, 'passage']])
    await expect(panel.locator('.highlights')).toContainText(note)
    await expect(panel.locator('.highlights')).toContainText(quote)
    expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBe(330)
    await panel.getByRole('button', { name: 'Edit note' }).click()
    await panel.getByLabel('Note (optional)').fill(note + ' during checkout')
    await panel.getByRole('button', { name: 'Save note' }).click()
    await expect(panel.getByRole('status')).toHaveText('Note updated.')
    await dashboard.getByLabel('Search library').fill('signature checkout')
    await expect(dashboard.locator('.cards article')).toHaveCount(1)
    await dashboard.getByLabel('Search library').fill('unknownterm')
    await expect(dashboard.locator('.cards article')).toHaveCount(0)
    await select(page)
    await clickInBackground(panel, 'Highlight selection')
    await panel.getByRole('button', { name: 'Save highlight' }).click()
    await expect(panel.getByRole('alert')).toContainText('Already highlighted')
    await panel.getByRole('button', { name: 'Cancel' }).click()
    await panel.screenshot({ path: info.outputPath('panel.png'), fullPage: true })
  } finally { await ctx.close() }

  const again = await launch(info)
  try {
    const dash = again.dashboard
    const late = article.replace('<p id="passage">', '<div>New introduction</div><p id="passage">')
    bodyText = late.split('<p id=')[0] + '<div id="late"></div><script>setTimeout(()=>document.querySelector("#late").innerHTML=' +
        JSON.stringify(late.slice(late.indexOf('<p id='))) + ',800)</script>'
    // Brave may independently restore an unrelated copy on browser startup.
    const startup = new Set(again.ctx.pages())
    await dash.getByRole('button', { name: 'Resume', exact: true }).click()
    const find = (part: string) => again.ctx.pages().find((p) => p.url().includes(part))
    await expect.poll(() => !!find('/reminder.html')).toBe(true)
    const recap = find('/reminder.html')!
    await expect(recap.locator('.recap')).toContainText('checkout')
    await expect(recap.locator('.recap')).toContainText('Suggested next step')
    await expect(recap.locator('.recap')).toContainText('% down')
    await recap.screenshot({ path: info.outputPath('recap.png'), fullPage: true })
    await recap.getByText('Continue to task').click()
    const resumed = () => again.ctx.pages().find((p) => p.url() === url && !startup.has(p))
    await expect.poll(() => Boolean(resumed())).toBe(true)
    const restored = resumed()!
    await expect(restored.locator('#passage')).toBeVisible({ timeout: 12000 })
    await expect.poll(() => marks(restored), { timeout: 10000 }).toEqual([[quote, 'passage']])
    await expect.poll(() => restored.evaluate(() => scrollY)).toBe(1550)
    await restored.locator('#passage b').hover()
    await expect(restored.locator('html > span')).toHaveCount(1)
    expect(await restored.locator('html').textContent()).not.toContain('checkout')
    await restored.screenshot({ path: info.outputPath('hover.png') })
    await expect.poll(() => restored.locator('#passage').evaluate((p) =>
      getComputedStyle(p, '::highlight(wherewasi-passage)').backgroundColor)).toBe('rgb(255, 225, 138)')
    await restored.mouse.wheel(0, 1200)
    await expect.poll(() => restored.evaluate(() => scrollY)).toBeGreaterThan(2100)
    await dash.getByText('Highlights · 1').click()
    await dash.getByText('Jump to passage').click()
    await expect(restored.locator('#passage')).toBeInViewport()
    await dash.getByText('Remove highlight').click()
    await dash.getByText('Confirm removal').click()
    await expect.poll(() => marks(restored)).toEqual([])
    await expect(dash.locator('.highlights')).toHaveCount(0)
  } finally { await again.ctx.close() }
})

test('Repeated terms · retain the right occurrence and preserve notes if the quote disappears', async ({}, info) => {
  const repeated = article + '<div>On the production endpoint, check this rule.</div><p id="prod">' + quote + '</p><div>Do not skip it in production.</div>'
  const { ctx, panel, page, dashboard } = await start(info, 'fixture', repeated)
  try {
    await save(page, panel, '#prod')
    await expect.poll(() => marks(page)).toEqual([[quote, 'prod']])
    await page.evaluate(() => document.body.prepend('More information.'))
    await panel.getByText('Jump to passage').click()
    await expect.poll(() => marks(page)).toEqual([[quote, 'prod']])
    await page.evaluate(() => document.querySelector('#prod')!.parentNode!.replaceChildren('Article withdrawn.'))
    await panel.getByText('Jump to passage').click()
    await expect(panel.getByRole('status')).toContainText('changed')
    await expect.poll(() => marks(page)).toEqual([])
    await expect(panel.locator('.highlights')).toContainText(note)
    await dashboard.getByRole('button', { name: 'Settings' }).click()
    await dashboard.getByPlaceholder('example.com', { exact: true }).fill('127.0.0.1')
    await dashboard.getByRole('button', { name: 'Add exclusion' }).click()
    await expect(panel.locator('.highlights')).toHaveCount(0)
  } finally { await ctx.close() }
})

test('Privacy · no site permission, ordinary Freeze still works', async ({}, info) => {
  const { ctx, page, panel } = await start(info, 'off')
  try {
    await select(page)
    await clickInBackground(panel, 'Highlight selection')
    await expect(panel.getByRole('alert')).toContainText('Allow this site')
    await expect(panel.locator('form')).toHaveCount(0)
  } finally { await ctx.close() }
})

test('Offline return · keep the saved lecture title when the site is unreachable', async ({}, info) => {
  const { ctx, page, dashboard } = await start(info, 'off')
  try {
    await page.close()
    await dashboard.getByRole('button', { name: 'Edit', exact: true }).click()
    await dashboard.getByLabel('Next action').fill('Review the lecture')
    await dashboard.getByRole('button', { name: 'Save changes' }).click()
    await ctx.setOffline(true)
    await dashboard.getByRole('button', { name: 'Resume', exact: true }).click()
    const reminder = () => ctx.pages().find((p) => p.url().includes('/reminder.html'))
    await expect.poll(() => !!reminder()).toBe(true)
    await expect(reminder()!.locator('.next')).toContainText('Review the lecture')
    await expect.poll(() => dashboard.evaluate(async () =>
      (await chrome.tabs.query({})).find((tab) => tab.url?.endsWith('/webhooks'))?.status)).toBe('complete')
    await expect(reminder()!.locator('.recap')).toContainText('Payment webhooks | Stripe')
  } finally { await ctx.close() }
})

test('Privacy · ignore editable text, verify export and revoke optional access where supported', async ({}, info) => {
  // Edge and Chrome drop temporary CDP installations with their optional grants on shutdown.
  const temporary = /(?:msedge|chrome)\.exe$/i.test(process.env.WHEREWASI_BROWSER ?? '')
  const { ctx, page, panel, dashboard } = await start(info, temporary ? 'fixture' : 'optional')
  try {
    await select(page, '#private')
    await clickInBackground(panel, 'Highlight selection')
    await expect(panel.getByRole('alert')).toContainText('Editable fields')
    await save(page, panel)
    await expect.poll(() => marks(page)).toEqual([[quote, 'passage']])
    await dashboard.getByRole('button', { name: 'Settings' }).click()
    if (!temporary) {
      await dashboard.getByRole('button', { name: 'Turn off Deep Resume' }).click()
      await expect.poll(() => marks(page)).toEqual([])
      await panel.getByText('Jump to passage').click()
      await expect(panel.getByRole('alert')).toContainText('Allow this site')
    }
    const downloaded = dashboard.waitForEvent('download')
    await dashboard.getByText('Export JSON').click()
    const json = await fs.readFile((await (await downloaded).path())!, 'utf8')
    expect(json).not.toContain('never-export-this')
    expect(JSON.parse(json).workspaces[0].highlights).toMatchObject([{ quote, note }])
    if (temporary) {
      await dashboard.getByLabel('Domain', { exact: true }).fill('127.0.0.1')
      await dashboard.getByRole('button', { name: 'Add exclusion' }).click()
    } else {
      await dashboard.getByRole('button', { name: 'Delete all data', exact: true }).click()
      await dashboard.getByRole('button', { name: 'Confirm delete all' }).click()
    }
    await expect(panel.locator('.highlights')).toHaveCount(0)
    await expect.poll(() => marks(page)).toEqual([])
  } finally { await ctx.close() }
})

test('Weekend course · a tutorial checkpoint, an article, an unread link and a written next step', async ({}, info) => {
  const { ctx, open, dashboard, base } = await launch(info)
  try {
    bodyText = article
    const media = await fs.readFile('marketing/WhereWasI-Promo.mp4')
    const videoUrl = 'https://www.youtube.com/watch?v=course'
    await ctx.route('https://www.youtube.com/**', (route) => route.fulfill({
      contentType: 'text/html', body: '<title>Payment webhooks tutorial - YouTube</title>' +
        '<video class="html5-main-video" muted src="data:video/mp4;base64,' + media.toString('base64') + '"></video>',
    }))
    const video = await open(videoUrl)
    await expect.poll(() => video.locator('video').evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(9)
    await video.locator('video').evaluate((v: HTMLVideoElement) => { v.currentTime = 7 })
    const page = await open(url)
    await page.evaluate(() => scrollTo(0, 1500))
    const popup = await open(base + '/popup.html')
    await popup.getByLabel('Workspace name').fill('Weekend course')
    await popup.getByLabel('Next action').fill('Implement the webhook handler')
    await popup.getByRole('button', { name: 'Freeze workspace', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved 2 tabs')
    const reading = await open(url + '/reference')
    await reading.bringToFront()
    await clickInBackground(popup, 'Save this link for later')
    await popup.getByLabel('Workspace', { exact: true }).selectOption({ label: 'Weekend course' })
    await popup.getByRole('button', { name: 'Save link', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved to Read later')
    await reading.close()
    await dashboard.getByText('Session recap').click()
    await expect(dashboard.locator('.recap')).toContainText('1 unread')
    await expect(dashboard.locator('.recap')).toContainText('0:07 /')
    await expect(dashboard.locator('.recap')).toContainText('Payment')
    await expect(dashboard.locator('.recap')).toContainText('% down')
    await dashboard.getByLabel('Resume destination').selectOption('current')
    await dashboard.getByRole('button', { name: 'Resume', exact: true }).click()
    const reminder = () => ctx.pages().find((p) => p.url().includes('/reminder.html'))
    await expect.poll(() => !!reminder()).toBe(true)
    const recap = reminder()!
    await expect(recap.locator('.next')).toContainText('Implement the webhook handler')
    await expect(recap.locator('.recap')).not.toContainText('Suggested next step')
    await expect(recap.locator('.recap')).toContainText('0:07 /')
    await expect(recap.locator('.recap')).toContainText('1 unread')
    await recap.screenshot({ path: info.outputPath('course.png'), fullPage: true })
    await recap.getByText('Continue to task').click()
    await expect.poll(() => dashboard.evaluate(async () =>
      (await chrome.tabs.query({ currentWindow: true, active: true }))[0].url)).toBe(url)
    await select(page)
    await popup.goto(base + '/popup.html')
    await page.bringToFront()
    await popup.reload()
    await save(page, popup)
    await expect.poll(() => marks(page)).toEqual([[quote, 'passage']])
  } finally { await ctx.close() }
})

test('Long break · a two-day-old workspace gets a recap and a recent one resumes directly', async ({}, info) => {
  const { ctx, dashboard, page } = await start(info)
  try {
    await dashboard.getByLabel('Resume destination').selectOption('current')
    const resume = dashboard.getByRole('button', { name: 'Resume', exact: true })
    await resume.click()
    await expect(dashboard.getByRole('status')).toContainText('Reused 1')
    const reminder = () => ctx.pages().find((p) => p.url().includes('/reminder.html'))
    expect(reminder()).toBeUndefined()
    // Simulate returning on Monday without changing the system clock.
    await dashboard.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('wherewasi')
        request.onsuccess = () => resolve(request.result)
      })
      const tx = db.transaction(['workspaces', 'tabs'], 'readwrite')
      const friday = Date.now() - 2 * 86400000
      for (const table of ['workspaces', 'tabs']) {
        const cursor = tx.objectStore(table).openCursor()
        cursor.onsuccess = () => {
          const row = cursor.result
          if (!row) return
          const value = row.value
          if (value.progress) value.progress.savedAt = friday
          if (table === 'workspaces') Object.assign(value, { createdAt: friday, updatedAt: friday, lastResumedAt: friday })
          row.update(value)
          row.continue()
        }
      }
      await new Promise<void>((resolve) => { tx.oncomplete = () => resolve() })
      db.close()
    })
    await resume.click()
    await expect.poll(() => !!reminder()).toBe(true)
    await expect(reminder()!.locator('.recap')).toContainText('Continue reading')
    await reminder()!.getByText('Continue to task').click()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(1550)
  } finally { await ctx.close() }
})

if (process.env.WHEREWASI_LIVE) test('Live Chrome documentation · highlight, reopen and jump', async ({}, info) => {
  const { ctx, open, base, freeze, dashboard } = await launch(info, 'fixture', ['https://developer.chrome.com/*'])
  try {
    const doc = await ctx.newPage()
    await doc.goto('https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts', {
      waitUntil: 'domcontentloaded', timeout: 30000,
    })
    const target = doc.locator('article p').filter({ hasText: /content scripts/i }).first()
    await expect(target).toBeVisible()
    await target.scrollIntoViewIfNeeded()
    await freeze('Extension development')
    const panel = await open(base + '/panel.html')
    await doc.bringToFront()
    await target.evaluate((p) => window.getSelection()!.selectAllChildren(p))
    await clickInBackground(panel, 'Highlight selection')
    await expect(panel.locator('blockquote')).toBeVisible()
    await panel.getByLabel('Note (optional)').fill('Check which execution world can access the page')
    await panel.getByRole('button', { name: 'Save highlight' }).click()
    await expect(panel.getByRole('status')).toContainText('Highlight saved')
    await expect.poll(() => marks(doc)).toHaveLength(1)
    const original = await marks(doc)
    const address = doc.url()
    await doc.close()
    await dashboard.getByRole('button', { name: 'Resume', exact: true }).click()
    const find = () => ctx.pages().find((p) => p.url() === address)
    await expect.poll(() => Boolean(find()), { timeout: 25000 }).toBe(true)
    const restored = find()!
    await expect.poll(() => marks(restored), { timeout: 25000 }).toEqual(original)
    await expect(panel.locator('.highlights')).toContainText('execution world')
    await panel.getByText('Jump to passage').click()
    await expect(restored.locator('article p').filter({ hasText: /content scripts/i }).first()).toBeInViewport()
    await restored.screenshot({ path: info.outputPath('live-docs.png') })
  } finally { await ctx.close() }
})

test('Two projects on the same URL · isolated marks, closed-page jump and deletion', async ({}, info) => {
  const { ctx, page, panel, dashboard, freeze } = await start(info)
  try {
    await save(page, panel)
    await freeze('Other project')
    await page.close()
    const first = dashboard.locator('article').filter({ hasText: 'Payments integration' })
    const other = dashboard.locator('article').filter({ hasText: 'Other project' })
    await expect(other.locator('.highlights')).toHaveCount(0)
    await other.getByRole('button', { name: 'Resume', exact: true }).click()
    const copies = () => ctx.pages().filter((p) => p.url() === url)
    await expect.poll(() => copies().length).toBe(1)
    const unrelated = copies()[0]
    await expect.poll(() => unrelated.evaluate(() => scrollY)).toBe(1550)
    expect(await marks(unrelated)).toEqual([])
    await first.getByText('Highlights · 1').click()
    await first.getByText('Jump to passage').click()
    await expect.poll(() => copies().length).toBe(2)
    const opened = copies().find((p) => p !== unrelated)!
    await expect.poll(() => marks(opened)).toEqual([[quote, 'passage']])
    await expect(opened.locator('#passage')).toBeInViewport()
    expect(await marks(unrelated)).toEqual([])
    await first.getByRole('button', { name: 'Delete', exact: true }).click()
    await first.getByRole('button', { name: 'Confirm delete' }).click()
    await expect.poll(() => marks(opened)).toEqual([])
    await expect(first).toHaveCount(0)
  } finally { await ctx.close() }
})
