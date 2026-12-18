import { allowedUrl } from '../domain/urlPolicy'
import { preferences } from '../services/settings'

// An unavailable or still-initializing window must never replace its last good snapshot.
export async function readWindowSnapshot(windowId: number) {
  if (!(await chrome.permissions.contains({ permissions: ['tabs'] }))) return
  const window = await chrome.windows.get(windowId, { populate: true }).catch(() => undefined)
  if (
    !window?.tabs?.length ||
    window.incognito ||
    window.tabs.some((tab) => !tab.pendingUrl && !tab.url)
  )
    return
  const excluded = await preferences()
  const urls = new Map<string, string>()
  for (const tab of window.tabs) {
    const url = allowedUrl(tab.pendingUrl || tab.url || '', excluded)
    if (!tab.incognito && url && !urls.has(url.href)) urls.set(url.href, tab.title || '')
  }
  const active = window.tabs.find((tab) => tab.active && !tab.incognito)
  const activeUrl = allowedUrl(active?.pendingUrl || active?.url || '', excluded)?.href
  return { urls, excluded, activeUrl }
}
