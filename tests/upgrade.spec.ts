import { chromium, expect, test, type Page } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'

const previousBuild = process.env.WHEREWASI_PREVIOUS_BUILD

async function exportSnapshot(dashboard: Page) {
  await dashboard.getByRole('button', { name: 'Settings', exact: true }).click()
  const download = dashboard.waitForEvent('download')
  await dashboard.getByRole('button', { name: 'Export JSON' }).click()
  return JSON.parse(await fs.readFile((await (await download).path())!, 'utf8'))
}

test('upgrade an existing unpacked extension in place and resume its saved task', async ({}, info) => {
  test.skip(!previousBuild, 'Set WHEREWASI_PREVIOUS_BUILD to the previous unpacked release.')
  test.setTimeout(90000)
  const installed = info.outputPath('installed')
  const profile = info.outputPath('profile')
  await fs.cp(previousBuild!, installed, { recursive: true })
  const launch = () =>
    chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      args: ['--disable-extensions-except=' + installed, '--load-extension=' + installed],
    })
  let context = await launch()
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    const previous = JSON.parse(await fs.readFile(path.join(previousBuild!, 'manifest.json'), 'utf8'))
    expect(await worker.evaluate(() => chrome.runtime.getManifest().version)).toBe(previous.version)
    const url = 'https://upgrade.example.test/task'
    await context.route(url, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Project notes</title>' }),
    )
    const article = await context.newPage()
    await article.goto(url)
    const popup = await context.newPage()
    await popup.goto(origin + '/popup.html')
    await popup.getByLabel('Workspace name').fill('Pre-migration task')
    await popup.getByLabel('Where you left off').fill('Read the notes')
    await popup.getByLabel('Next action').fill('Compare the findings')
    await popup.getByRole('button', { name: 'Freeze workspace' }).click()
    await expect(popup.getByRole('status')).toContainText('Saved 1 tabs')
    // Save a separate reading link so the working tab remains available after the upgrade.
    await context.route(url + '/reading', route => route.fulfill({contentType:'text/html', body:'<title>Reference</title>'}))
    const readingPage = await context.newPage()
    await readingPage.goto(url + '/reading')
    await readingPage.bringToFront()
    await popup
      .getByRole('button', { name: 'Save this link for later' })
      .evaluate((button: HTMLButtonElement) => button.click())
    await expect(popup.locator('.url')).toHaveText(url + '/reading')
    await popup
      .getByLabel('Workspace', { exact: true })
      .selectOption({ label: 'Pre-migration task' })
    await popup.getByRole('button', { name: 'Save link', exact: true }).click()
    await expect(popup.getByRole('status')).toContainText('Saved to Read later')
    let dashboard = await context.newPage()
    await dashboard.goto(origin + '/dashboard.html')
    await dashboard.getByRole('button', { name: 'Settings', exact: true }).click()
    await dashboard.getByLabel('Domain', { exact: true }).fill('excluded.example.test')
    await dashboard.getByRole('button', { name: 'Add exclusion' }).click()
    await expect(dashboard.getByRole('status')).toContainText('Exclusion saved')
    await dashboard.getByRole('button', { name: 'Frozen', exact: true }).click()
    await dashboard.getByLabel('Resume destination').selectOption('current')
    await dashboard.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(dashboard.getByRole('status')).toContainText('Reused 1')
    const before = await exportSnapshot(dashboard)
    expect(before.workspaces[0].status).toBe('frozen')
    await context.close()

    // Chrome identifies an unpacked extension by path. Update at the same path and reuse its profile.
    await fs.cp(path.resolve('dist'), installed, { recursive: true, force: true })
    context = await launch()
    const upgraded = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
    expect(new URL(upgraded.url()).host).toBe(new URL(origin).host)
    const current = JSON.parse(await fs.readFile('public/manifest.json', 'utf8'))
    expect(current.version).not.toBe(previous.version)
    expect(await upgraded.evaluate(() => chrome.runtime.getManifest().version)).toBe(current.version)
    dashboard = await context.newPage()
    await dashboard.goto(origin + '/dashboard.html')
    await expect(dashboard.getByRole('region', { name: 'Try Deep Resume' })).toBeVisible()
    expect(context.pages().filter(page => page.url().endsWith('/welcome.html'))).toHaveLength(0)
    expect(await exportSnapshot(dashboard)).toEqual(before)
    await dashboard.getByRole('button', { name: 'Frozen', exact: true }).click()
    await dashboard.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(dashboard.getByRole('status')).toContainText('Opened 1')
    await expect
      .poll(() => context.pages().some((page) => page.url().includes('/reminder.html?')))
      .toBe(true)
    const reminder = context.pages().find((page) => page.url().includes('/reminder.html?'))!
    await expect(reminder.getByText('Compare the findings')).toBeVisible()
  } finally {
    await context.close()
  }
})
