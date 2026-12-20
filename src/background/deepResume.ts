import { db } from '../storage/database'
import { checkedProgress } from '../domain/progress'
import { allowedUrl } from '../domain/urlPolicy'
import { deepSettings, permittedPage, siteAccess } from '../services/deepSettings'
import { inject } from '../services/progress'
import { ordered, sessionForWindow } from '../services/autosave'
import { paintHighlights } from './paintHighlights'

// Manual resumes and individual reading links only own the explicitly opened tab.
type Binding = { windowId: number; url: string; workspaceId?: string; readingId?: string; jump?: string; highlightsOnly?: boolean }
const key = (tabId: number) => 'progress:' + tabId

async function owner(tab: chrome.tabs.Tab, url: string): Promise<Binding | undefined> {
  if (tab.id === undefined || tab.incognito) return
  const name = key(tab.id)
  const binding = (await chrome.storage.session.get(name))[name] as Binding | undefined
  if (binding?.windowId === tab.windowId && binding.url === url) return binding
  if (binding) await chrome.storage.session.remove(name)
  const session = sessionForWindow(tab.windowId)
  if (session) return { workspaceId: session.workspaceId, windowId: tab.windowId, url }
}

async function pageFor(binding: Binding) {
  const { readingId, workspaceId, url } = binding
  if (readingId) {
    const item = await db.later.get(readingId)
    return item?.url === url ? item : undefined
  }
  if (!workspaceId) return
  const working = await db.tabs.where('workspaceId').equals(workspaceId)
    .and((tab) => tab.url === url).first()
  return working ?? db.later.where('workspaceId').equals(workspaceId)
    .and((item) => item.url === url && Boolean(item.readingOnly)).first()
}

async function connect(tab: chrome.tabs.Tab, explicit = false, restore = true) {
  if (tab.id === undefined || tab.incognito || tab.discarded || !tab.url ||
      tab.status !== 'complete' || !allowedUrl(tab.url, [])) return
  const binding = await owner(tab, tab.url)
  if (!binding) return
  const settings = await deepSettings()
  const url = permittedPage(tab.url, settings)
  if (!url) return
  const page = await pageFor(binding)
  const workspaceId = page?.workspaceId ?? binding.workspaceId
  if (binding.jump) {
    await chrome.storage.session.set({ [key(tab.id)]: { ...binding, jump: undefined } })
  }
  if (workspaceId) await paintHighlights(tab.id, workspaceId, url.href, binding.jump).catch(() => undefined)
  if (binding.highlightsOnly) return
  // A newly created auto-saving tab may still be waiting for its first snapshot.
  if (!page && !sessionForWindow(tab.windowId)) return
  await inject(tab.id, url, settings, explicit ? 'restore' : 'watch', restore && !binding.jump ? page?.progress : undefined)
}

async function workspaceFor(tab: chrome.tabs.Tab, url: string) {
  const binding = await owner(tab, url)
  if (binding?.readingId) return (await pageFor(binding))?.workspaceId
  return binding?.workspaceId
}

export async function syncHighlights(workspaceId: string, url: string, source?: number) {
  const permitted = permittedPage(url, await deepSettings())
  const tabs = await chrome.tabs.query({})
  await Promise.allSettled(tabs.map(async (tab) => {
    if (tab.id === undefined || tab.incognito || tab.url !== url || tab.pendingUrl) return
    const current = await workspaceFor(tab, url)
    if (!current && source === tab.id && permitted) {
      await chrome.storage.session.set({ [key(source)]: { windowId: tab.windowId, url, workspaceId, highlightsOnly: true } })
    } else if (current !== workspaceId) return
    await chrome.tabs.sendMessage(tab.id, { kind: 'clearPassages' }).catch(() => undefined)
    if (permitted) await paintHighlights(tab.id, workspaceId, url)
  }))
}

export async function jumpHighlight(workspaceId: string, highlightId: string) {
  const item = (await db.workspaces.get(workspaceId))?.highlights?.find((entry) => entry.id === highlightId)
  if (!item) throw new Error('This highlight was removed.')
  const { url } = item
  if (!permittedPage(url, await deepSettings()))
    throw new Error('Allow this site in Deep Resume settings to jump to this passage.')
  const tabs = await chrome.tabs.query({})
  for (const tab of tabs.sort((a, b) => Number(b.active) - Number(a.active))) {
    if (!tab.id || tab.incognito || tab.pendingUrl || tab.url !== url ||
        await workspaceFor(tab, url) !== workspaceId) continue
    await chrome.windows.update(tab.windowId, { focused: true })
    await chrome.tabs.update(tab.id, { active: true })
    await chrome.tabs.sendMessage(tab.id, { kind: 'jumpToPassage' }).catch(() => undefined)
    return paintHighlights(tab.id, workspaceId, url, highlightId)
  }
  // Bind before navigating so even a cached page gets the explicit jump exactly once.
  const current = await chrome.windows.getCurrent()
  const other = current.id !== undefined && sessionForWindow(current.id)
  const tab = other && other.workspaceId !== workspaceId
    ? (await chrome.windows.create({ url: 'about:blank' }))?.tabs?.[0]
    : await chrome.tabs.create({ url: 'about:blank' })
  if (!tab?.id) throw new Error('Could not open this page.')
  await chrome.storage.session.set({
    [key(tab.id)]: { windowId: tab.windowId, workspaceId, url, jump: highlightId },
  })
  await chrome.tabs.update(tab.id, { url })
}

export async function bindRestored(
  restored: Map<string, number | undefined>, windowId: number, workspaceId: string, autoSaving: boolean,
) {
  if (autoSaving && !(await siteAccess()).length) return
  await Promise.allSettled([...restored].map(async ([url, id]) => {
    if (id === undefined) return
    if (autoSaving) await chrome.storage.session.remove(key(id))
    else
      await chrome.storage.session.set({ [key(id)]: { windowId, workspaceId, url } })
    await chrome.tabs.sendMessage(id, { kind: 'clearPassages' }).catch(() => undefined)
    await connect(await chrome.tabs.get(id), true)
  }))
}

export async function openReading(id: string) {
  const item = await db.later.get(id)
  const settings = await deepSettings()
  if (!item || !allowedUrl(item.url, settings.excluded)) throw new Error('This link is unavailable.')
  const tab = await chrome.tabs.create({ url: item.url })
  if (tab.id === undefined || !permittedPage(item.url, settings)) return
  const binding: Binding = { windowId: tab.windowId, url: item.url, readingId: id }
  await chrome.storage.session.set({ [key(tab.id)]: binding })
  await connect(await chrome.tabs.get(tab.id), true)
}

async function checkpoint(tab: chrome.tabs.Tab, value: unknown) {
  const settings = await deepSettings()
  const url = permittedPage(tab.url ?? '', settings)
  if (!url) return false
  const progress = checkedProgress(value, url, settings.options)
  if (!progress) return false
  const binding = await owner(tab, url.href)
  if (!binding) return false
  await db.transaction('rw', db.tabs, db.later, db.settings, async () => {
    const preferences = await db.settings.get('preferences')
    if (!allowedUrl(url.href, preferences?.excludedDomains ?? [])) return
    const page = await pageFor(binding)
    if (!page) return
    if ('position' in page) await db.tabs.update(page.id, { progress })
    else await db.later.update(page.id, { progress })
  })
  return true
}

export async function refreshProgress(windowId?: number) {
  const tabs = await chrome.tabs.query(windowId === undefined ? {} : { windowId })
  await Promise.allSettled(tabs.map(async (tab) => {
    if (tab.id === undefined || tab.incognito || !tab.url?.startsWith('http')) return
    await chrome.tabs.sendMessage(tab.id, { kind: 'stopProgress' }).catch(() => undefined)
    await connect(tab, false, false)
  }))
}

export function installProgress() {
  let enabled = siteAccess().then((origins) => origins.length > 0)
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.tab ||
        sender.tab.incognito || message?.kind !== 'checkpoint' ||
        sender.url !== message.url || sender.tab.url !== message.url) return
    const tab = sender.tab
    void ordered(() => checkpoint(tab, message.value)).then(respond, () => respond(false))
    return true
  })
  chrome.tabs.onUpdated.addListener((_id, change, tab) => {
    if (change.status !== 'complete' && !change.url) return
    if (change.url) void chrome.tabs.sendMessage(_id, { kind: 'checkPassageUrl' }).catch(() => undefined)
    if (!tab.url?.startsWith('http') || tab.incognito) return
    void enabled.then((active) => {
      if (active) return ordered(() => connect(tab))
    }).catch(() => undefined)
  })
  chrome.tabs.onRemoved.addListener((id) => void chrome.storage.session.remove(key(id)))
  chrome.tabs.onDetached.addListener((id) => {
    void chrome.tabs.sendMessage(id, { kind: 'stopProgress' }).catch(() => undefined)
    void chrome.storage.session.remove(key(id))
  })
  function refresh() {
    enabled = siteAccess().then((origins) => origins.length > 0)
    void ordered(() => refreshProgress()).catch(() => undefined)
  }
  chrome.permissions.onAdded.addListener(refresh)
  chrome.permissions.onRemoved.addListener(refresh)
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'session') return
    for (const [name, change] of Object.entries(changes)) {
      if (!name.startsWith('autosave:') || change.newValue) continue
      const old = change.oldValue as { windowId?: number } | undefined
      if (old?.windowId !== undefined)
        void ordered(() => refreshProgress(old.windowId)).catch(() => undefined)
    }
  })
}
