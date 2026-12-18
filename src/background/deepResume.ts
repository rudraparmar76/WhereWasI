import { db } from '../storage/database'
import { checkedProgress } from '../domain/progress'
import { allowedUrl } from '../domain/urlPolicy'
import { deepSettings, permittedPage, siteAccess } from '../services/deepSettings'
import { inject } from '../services/progress'
import { ordered, sessionForWindow } from '../services/autosave'

// Manual resumes and individual reading links only own the explicitly opened tab.
type Binding = { windowId: number; url: string; workspaceId?: string; readingId?: string }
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
  // A newly created auto-saving tab may still be waiting for its first snapshot.
  if (!page && !sessionForWindow(tab.windowId)) return
  await inject(tab.id, url, settings, explicit ? 'restore' : 'watch', restore ? page?.progress : undefined)
}

export async function bindRestored(
  restored: Map<string, number | undefined>, windowId: number, workspaceId: string, autoSaving: boolean,
) {
  if (!(await siteAccess()).length) return
  await Promise.allSettled([...restored].map(async ([url, id]) => {
    if (id === undefined) return
    if (!autoSaving)
      await chrome.storage.session.set({ [key(id)]: { windowId, workspaceId, url } })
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
    if (!tab.url?.startsWith('http') || tab.incognito) return
    void enabled.then((active) => {
      if (active) return ordered(() => connect(tab))
    }).catch(() => undefined)
  })
  chrome.tabs.onRemoved.addListener((id) => void chrome.storage.session.remove(key(id)))
  chrome.tabs.onDetached.addListener((id) => void chrome.storage.session.remove(key(id)))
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
