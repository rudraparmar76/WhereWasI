import { test, expect, chromium } from '@playwright/test'
import path from 'node:path'

test('The Chrome action opens its popup and the popup opens the native side panel', async ({}, info) => {
  const ext = path.resolve('dist')
  const ctx = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium', args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext],
  })
  try {
    const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker')
    const page = ctx.pages()[0]
    await page.bringToFront()
    const cdp = await ctx.newCDPSession(page)
    await worker.evaluate(() => chrome.action.openPopup())
    const targets = async () => (await cdp.send('Target.getTargets')).targetInfos
    await expect.poll(async () => (await targets()).some(t => t.url.endsWith('/popup.html'))).toBe(true)
    // Chrome's toolbar popup is a separate target outside Playwright's ordinary pages.
    const target = (await targets()).find(t => t.url.endsWith('/popup.html'))!
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: false })
    async function run(expression: string) {
      const reply = new Promise<string>(resolve => {
        function receive(event: {sessionId: string; message: string}) {
          if (event.sessionId !== sessionId || JSON.parse(event.message).id !== 1) return
          cdp.off('Target.receivedMessageFromTarget', receive)
          resolve(event.message)
        }
        cdp.on('Target.receivedMessageFromTarget', receive)
      })
      await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, userGesture: true } }) })
      return JSON.parse(await reply).result.result.value
    }
    const button = "Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Open side panel' && !b.disabled)"
    await expect.poll(() => run('Boolean(' + button + ')')).toBe(true)
    await run(button + '.click()')
    await expect.poll(async () => (await targets()).some(t => t.url.endsWith('/panel.html'))).toBe(true)
  } finally { await ctx.close() }
})

