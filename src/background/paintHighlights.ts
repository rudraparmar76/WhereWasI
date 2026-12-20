import { pageHighlights } from '../browser/pageHighlights'
import { db } from '../storage/database'

export async function paintHighlights(tabId: number, workspaceId: string, url: string, jump?: string) {
  const workspace = await db.workspaces.get(workspaceId)
  const items = workspace?.highlights?.filter((entry) => entry.url === url)
  if (!items?.length) return
  const execute = async () => {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ['highlights.css'] })
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId }, func: pageHighlights, args: [{ mode: 'paint', url, items, ...(jump ? { jump } : {}) }],
    })
    return typeof frame?.result === 'string' ? frame.result : undefined
  }
  // Never block the autosave queue on a renderer that navigated away.
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([execute(), new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve('This page took too long to respond.'), 1800)
    })])
  } finally {
    clearTimeout(timer)
  }
}
