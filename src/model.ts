import Dexie, { type Table } from 'dexie'

export type Status = 'active' | 'frozen' | 'archived'
export interface Workspace {
  id: string
  name: string
  description: string
  nextAction: string
  status: Status
  createdAt: number
  updatedAt: number
  lastResumedAt?: number
}
export interface SavedTab {
  id: string
  workspaceId: string
  url: string
  title: string
  position: number
  capturedAt: number
}
export interface Later {
  id: string
  url: string
  title: string
  workspaceId?: string
  tags: string[]
  savedAt: number
  status: 'unread' | 'read'
}
interface Preferences {
  id: 'preferences'
  excludedDomains: string[]
}
export const db = new Dexie('wherewasi') as Dexie & {
  workspaces: Table<Workspace, string>
  tabs: Table<SavedTab, string>
  later: Table<Later, string>
  settings: Table<Preferences, string>
}
db.version(1).stores({
  workspaces: 'id,status,updatedAt', tabs: 'id,workspaceId',
  later: 'id,workspaceId,savedAt', settings: 'id',
})

export const id = () => crypto.randomUUID()
export const preferences = async () => (await db.settings.get('preferences'))?.excludedDomains ?? []

export function allowedUrl(value: string, excluded: string[]): URL | undefined {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return
    const parameters = [...url.searchParams.keys(), ...new URLSearchParams(url.hash.slice(1)).keys()]
    if (parameters.some(key => /(^|[_-])(token|password|passwd|secret|authorization|signature|credential|api[_-]?key|code)($|[_-])/i.test(key))) return
    if (excluded.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))) return
    return url
  } catch {
    return
  }
}

function tabAllowed(tab: chrome.tabs.Tab, excluded: string[]) {
  return !tab.incognito && allowedUrl(tab.pendingUrl ?? tab.url ?? '', excluded)
}

export async function capture(windowId: number) {
  if (!await chrome.permissions.contains({ permissions: ['tabs'] })) throw new Error('Tab access is missing. Check WhereWasI in Chrome extension settings.')
  const [tabs, excluded] = await Promise.all([chrome.tabs.query({ windowId }), preferences()])
  const eligible = tabs.filter(tab => tabAllowed(tab, excluded)).sort((a, b) => a.index - b.index)
  return { eligible, skipped: tabs.filter(tab => !eligible.includes(tab)), active: tabs.find(tab => tab.active) }
}

export async function freeze(windowId: number, fields: Pick<Workspace, 'name' | 'description' | 'nextAction'>, close: boolean) {
  const name = fields.name.trim()
  if (!name) throw new Error('Enter a workspace name.')
  const snapshot = await capture(windowId)
  const now = Date.now()
  const workspace: Workspace = { ...fields, id: id(), name, status: 'frozen', createdAt: now, updatedAt: now }
  if (!snapshot.eligible.length) throw new Error('There are no eligible tabs in this window.')
  await db.transaction('rw', db.workspaces, db.tabs, async () => {
    await db.workspaces.add(workspace)
    await db.tabs.bulkAdd(snapshot.eligible.map((tab, position) => ({
      id: id(), workspaceId: workspace.id, url: tab.pendingUrl ?? tab.url!,
      title: tab.title || tab.pendingUrl || tab.url!, position, capturedAt: now,
    })))
  })
  const candidates = close ? snapshot.eligible.flatMap(tab => tab.id === undefined ? [] : [{
    id: tab.id, url: tab.pendingUrl ?? tab.url!,
  }]) : []
  return { workspace, saved: snapshot.eligible.length, skipped: snapshot.skipped.length, candidates }
}

export async function closeSavedTabs(workspaceId: string, windowId: number, candidates: { id: number; url: string }[]) {
  const saved = new Set((await db.tabs.where('workspaceId').equals(workspaceId).toArray()).map(tab => tab.url))
  const excluded = await preferences()
  const results = await Promise.allSettled(candidates.map(async candidate => {
    if (!saved.has(candidate.url)) return false
    const tab = await chrome.tabs.get(candidate.id)
    if (tab.windowId !== windowId || !tabAllowed(tab, excluded) || (tab.pendingUrl ?? tab.url) !== candidate.url) return false
    await chrome.tabs.remove(candidate.id)
    return true
  }))
  return results.filter(result => result.status === 'fulfilled' && result.value).length
}

export async function resume(workspaceId: string, windowId?: number) {
  const workspace = await db.workspaces.get(workspaceId)
  if (!workspace) throw new Error('This workspace was deleted.')
  const [stored, excluded] = await Promise.all([db.tabs.where('workspaceId').equals(workspaceId).sortBy('position'), preferences()])
  const unique = new Set(stored.flatMap(tab => {
    const url = allowedUrl(tab.url, excluded)
    return url ? [url.href] : []
  }))
  if (!unique.size) throw new Error('This workspace has no eligible URLs.')
  let opened = 0
  let reused = 0
  let failed = 0
  let firstTabId: number | undefined
  let destination = windowId
  if (destination === undefined) {
    const urls = [...unique]
    const first = urls[0]
    const created = await chrome.windows.create({ url: first, focused: true, incognito: false })
    if (created?.id === undefined) throw new Error('Chrome did not open a window.')
    firstTabId = created.tabs?.[0]?.id
    destination = created.id
    unique.delete(first)
    opened++
  } else {
    const currentWindow = await chrome.windows.get(destination)
    if (currentWindow.incognito) throw new Error('Choose a regular Chrome window.')
  }
  const existing = await chrome.tabs.query({ windowId: destination })
  if (windowId === undefined) firstTabId ??= existing[0]?.id
  const open = new Map(existing.map(tab => [tab.pendingUrl ?? tab.url, tab]))
  for (const url of unique) {
    const match = open.get(url)
    if (match) {
      reused++
      firstTabId ??= match.id
      continue
    }
    try {
      const tab = await chrome.tabs.create({ windowId: destination, url, active: false })
      firstTabId ??= tab.id
      opened++
    } catch {
      failed++
    }
  }
  if (!opened && !reused) throw new Error('Chrome could not reopen these tabs.')
  if (windowId !== undefined && firstTabId !== undefined) {
    await chrome.tabs.update(firstTabId, { active: true }).catch(() => undefined)
  }
  await db.workspaces.update(workspaceId, { status: 'active', lastResumedAt: Date.now() })
  await chrome.storage.session.set({ ['context:' + destination]: workspaceId })
  let reminderFailed = false
  if (workspace.nextAction.trim()) {
    const reminder = chrome.runtime.getURL('reminder.html')
    const params = new URLSearchParams({ workspace: workspaceId })
    if (firstTabId !== undefined) params.set('tab', String(firstTabId))
    const url = reminder + '?' + params
    const previous = existing.find(tab => (tab.pendingUrl || tab.url || '').startsWith(reminder + '?'))
    try {
      if (previous?.id !== undefined) await chrome.tabs.update(previous.id, { url, active: true })
      else await chrome.tabs.create({ windowId: destination, url, active: true })
    } catch { reminderFailed = true }
  }
  return { reminderFailed, opened, reused, failed, skipped: stored.length - opened - reused - failed }
}

export async function saveLater(tab: chrome.tabs.Tab, workspaceId?: string) {
  if (!tabAllowed(tab, await preferences())) throw new Error('This page is excluded or restricted.')
  await db.later.add({
    id: id(), url: tab.pendingUrl ?? tab.url!, title: tab.title || tab.pendingUrl || tab.url!,
    workspaceId: workspaceId || undefined, tags: [], savedAt: Date.now(), status: 'unread',
  })
}

export async function deleteWorkspace(workspaceId: string) {
  await db.transaction('rw', db.workspaces, db.tabs, db.later, async () => {
    await db.workspaces.delete(workspaceId)
    await db.tabs.where('workspaceId').equals(workspaceId).delete()
    await db.later.where('workspaceId').equals(workspaceId).modify(item => { delete item.workspaceId })
  })
}

export async function clearData() {
  await db.transaction('rw', db.workspaces, db.tabs, db.later, db.settings, async () => {
    await Promise.all([db.workspaces.clear(), db.tabs.clear(), db.later.clear(), db.settings.clear()])
  })
  await chrome.storage.session.clear()
}

export async function exportData() {
  return db.transaction('r', db.workspaces, db.tabs, db.later, db.settings, async () => ({
    version: 1, workspaces: await db.workspaces.toArray(), tabs: await db.tabs.toArray(),
    readLater: await db.later.toArray(), preferences: await db.settings.get('preferences') ?? { excludedDomains: [] },
  }))
}
