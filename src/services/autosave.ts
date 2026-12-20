import { readingGroupsKey, ungroupFinishedReading } from '../browser/readingGroups'
import { readWindowSnapshot } from '../browser/windowSnapshot'
import {
  enrollDraftWindow,
  expiryAlarm,
  initializeDrafts,
  isDraftWindow,
  pauseDraftWindow,
  pruneDrafts,
  syncDraft,
} from '../background/draftWindows'
import { db } from '../storage/database'
import { allowedUrl } from '../domain/urlPolicy'
import type { SavedTab } from '../domain/types'
import { preferences } from './settings'
import { updateRewind } from '../domain/rewind'
import { appendSavedTab } from './workspaces'

interface Session {
  workspaceId: string
  windowId: number
  finishedReading?: string[]
  undo?: string
}
const sessions = new Map<number, Session>()
const closing = new Set<number>()
const key = (id: string) => 'autosave:' + id

// Commands and tab/window events share a queue. An old snapshot must never commit after Freeze.
let pending: Promise<unknown> = Promise.resolve()
export function ordered<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation)
  pending = result.catch(() => undefined)
  return result
}

export function sessionForWorkspace(id: string) {
  return [...sessions.values()].find((s) => s.workspaceId === id)
}

export function sessionForWindow(windowId: number) {
  return sessions.get(windowId)
}

async function setFrozen(id: string) {
  await db.workspaces
    .where('id')
    .equals(id)
    .and((w) => w.status === 'active')
    .modify({ status: 'frozen' })
}

export async function stopTracking(windowId: number) {
  const session = sessions.get(windowId)
  if (!session) return
  sessions.delete(windowId)
  await chrome.storage.session.remove(key(session.workspaceId))
  await setFrozen(session.workspaceId)
}

export async function startTracking(workspaceId: string, windowId: number) {
  const session: Session = { workspaceId, windowId }
  await chrome.storage.session.set({ [key(workspaceId)]: session })
  sessions.set(windowId, session)
  await db.workspaces.update(workspaceId, { status: 'active' })
}

// Chromium can temporarily show just the hostname while loading or offline.
function pageTitle(url: string, title: string, previous?: string) {
  const { hostname, host } = new URL(url)
  return !title || title === url || title === 'about:blank' || title === hostname || title === host
    ? previous || title || url : title
}

async function synchronize(windowId: number, rememberRemoval = true) {
  const session = sessions.get(windowId)
  if (!session || closing.has(windowId)) return
  const snapshot = await readWindowSnapshot(windowId)
  if (!snapshot || closing.has(windowId)) return
  const { urls, activeUrl } = snapshot
  const finished = session.finishedReading ?? []
  const stillOpen = finished.filter((url) => urls.has(url))
  for (const url of stillOpen) urls.delete(url)
  let removed: SavedTab | undefined
  await db.transaction('rw', db.tabs, db.workspaces, db.later, db.settings, async () => {
    const workspace = await db.workspaces.get(session.workspaceId)
    if (workspace?.status !== 'active' || closing.has(windowId)) return
    const previous = await db.tabs
      .where('workspaceId')
      .equals(session.workspaceId)
      .sortBy('position')
    const reading = await db.later.where('workspaceId').equals(session.workspaceId).toArray()
    const settings = await db.settings.get('preferences')
    const excluded = settings?.excludedDomains ?? []
    for (const url of urls.keys()) {
      if (!allowedUrl(url, excluded)) urls.delete(url)
    }
    if (closing.has(windowId)) return
    for (const item of reading) {
      if (item.readingOnly) urls.delete(item.url)
    }
    const byUrl = new Map(previous.map((tab) => [tab.url, tab]))
    const now = Date.now()
    const next = [...urls].map(([url, title], position) => ({
      id: byUrl.get(url)?.id ?? crypto.randomUUID(),
      workspaceId: session.workspaceId,
      url,
      title: pageTitle(url, title, byUrl.get(url)?.title),
      position,
      capturedAt: byUrl.get(url)?.capturedAt ?? now,
      progress: byUrl.get(url)?.progress ?? workspace.rewind?.find((page) => page.url === url)?.progress,
    }))
    const lastFocusedTabId = next.find((tab) => tab.url === activeUrl)?.id ??
      next.find((tab) => tab.id === workspace.lastFocusedTabId)?.id
    if (
      next.length === previous.length &&
      next.every((t, i) => t.url === previous[i].url && t.title === previous[i].title)
    ) {
      if (workspace.lastFocusedTabId !== lastFocusedTabId)
        await db.workspaces.update(workspace.id, { lastFocusedTabId, lastActivityAt: now })
      return
    }
    const lost = previous.filter((tab) => !urls.has(tab.url))
    const unavailable = new Set([...urls.keys(), ...finished])
    for (const item of reading) {
      if (item.readingOnly) unavailable.add(item.url)
    }
    const eligible = lost.filter((tab) => !unavailable.has(tab.url) && allowedUrl(tab.url, excluded))
    removed = eligible[0]
    const rewind = settings?.rewindDisabled ? [] :
      updateRewind(workspace.rewind ?? [], eligible, unavailable, excluded, now)
    await db.tabs.bulkDelete(lost.map((tab) => tab.id))
    await db.tabs.bulkPut(next)
    await db.workspaces.update(session.workspaceId, { updatedAt: now, lastActivityAt: now, lastFocusedTabId, rewind })
  })
  if (stillOpen.length !== finished.length || (removed && rememberRemoval)) {
    session.finishedReading = stillOpen
    if (removed && rememberRemoval) session.undo = removed.url
    await chrome.storage.session.set({ [key(session.workspaceId)]: session })
  }
}

export async function finishReading(itemId: string, workspaceId?: string) {
  const item = await db.later.get(itemId)
  if (!item) return
  if (item.workspaceId !== workspaceId)
    throw new Error('The reading link has moved to another workspace.')
  const session = workspaceId && sessionForWorkspace(workspaceId)
  if (session && item.readingOnly) {
    // Keep any open copies out of the working list until the last copy closes.
    const open = await chrome.tabs.query({ windowId: session.windowId })
    if (open.some((tab) => (tab.pendingUrl || tab.url) === item.url)) {
      session.finishedReading = [...new Set([...(session.finishedReading ?? []), item.url])]
      await chrome.storage.session.set({ [key(session.workspaceId)]: session })
    }
  }
  const deleted = await db.later
    .where('id')
    .equals(itemId)
    .and((current) => current.workspaceId === workspaceId)
    .delete()
  if (deleted && workspaceId)
    await ungroupFinishedReading(workspaceId, item.url).catch(() => undefined)
}

export async function freezeSession(workspaceId: string) {
  const session = sessionForWorkspace(workspaceId)
  if (session) {
    await synchronize(session.windowId)
    await stopTracking(session.windowId)
  }
}

export async function undoRemoval(workspaceId: string) {
  const session = sessionForWorkspace(workspaceId)
  const url = session?.undo && allowedUrl(session.undo, await preferences())
  if (!session || !url) throw new Error('No eligible tab to restore.')
  await recoverTab(session, url.href)
}

export async function restoreRewind(workspaceId: string, url: string) {
  const session = sessionForWorkspace(workspaceId)
  if (!session) {
    await appendSavedTab(workspaceId, url, true)
    return 'Added to the workspace for your next resume.'
  }
  const workspace = await db.workspaces.get(workspaceId)
  if (!workspace?.rewind?.some((page) => page.url === url) || !allowedUrl(url, await preferences()))
    throw new Error('This page is no longer available in Rewind.')
  await recoverTab(session, url)
  return 'Restored in the workspace window.'
}

async function recoverTab(session: Session, url: string) {
  const tabs = await chrome.tabs.query({ windowId: session.windowId })
  if (!tabs.some((t) => (t.pendingUrl || t.url) === url)) {
    await chrome.tabs.create({ windowId: session.windowId, url })
  }
  if (session.undo === url) {
    delete session.undo
    await chrome.storage.session.set({ [key(session.workspaceId)]: session })
  }
  await synchronize(session.windowId, false)
}

async function initialize() {
  const [entries, windows] = await Promise.all([
    chrome.storage.session.get(null),
    chrome.windows.getAll(),
  ])
  const open = new Set(windows.filter((w) => !w.incognito).map((w) => w.id))
  for (const [name, value] of Object.entries(entries)) {
    if (!name.startsWith('autosave:')) continue
    const s = value as Session
    if (
      s &&
      open.has(s.windowId) &&
      (await db.workspaces.get(s.workspaceId))?.status === 'active'
    ) {
      sessions.set(s.windowId, s)
    } else await chrome.storage.session.remove(name)
  }
  // A restart, upgrade or a legacy Resume label may have no surviving session binding.
  for (const task of await db.workspaces.where('status').equals('active').toArray()) {
    if (!sessionForWorkspace(task.id)) await setFrozen(task.id)
  }
  await initializeDrafts(open)
  for (const id of sessions.keys()) await synchronize(id, false)
}

export function installTracking() {
  const ready = ordered(initialize)
  const report = (error: unknown) =>
    console.error('Workspace auto-save failed', error instanceof Error ? error.name : 'Error')
  void ready.catch(report)
  const scheduled = new Set<number>()
  function changed(windowId: number) {
    void ready
      .then(() => {
        if (
          (!sessions.has(windowId) && !isDraftWindow(windowId)) ||
          closing.has(windowId) ||
          scheduled.has(windowId)
        )
          return
        scheduled.add(windowId)
        return ordered(async () => {
          scheduled.delete(windowId)
          if (sessions.has(windowId)) await synchronize(windowId)
          else await syncDraft(windowId, () => closing.has(windowId))
        })
      })
      .catch(report)
  }
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === expiryAlarm) void ordered(pruneDrafts).catch(report)
  })
  chrome.windows.onCreated.addListener((window) => {
    void ordered(async () => {
      if (window.id === undefined || closing.has(window.id) || sessions.has(window.id)) return
      await enrollDraftWindow(window)
      await syncDraft(window.id, () => closing.has(window.id!))
    }).catch(report)
  })
  chrome.tabs.onCreated.addListener((tab) => {
    changed(tab.windowId)
    void ready
      .then(() => {
        if (tab.id !== undefined && isDraftWindow(tab.windowId))
          return chrome.action.setBadgeText({ tabId: tab.id, text: 'D' })
      })
      .catch(report)
  })
  chrome.tabs.onUpdated.addListener((_id, info, tab) => {
    if (info.url || info.title || info.status === 'complete') changed(tab.windowId)
  })
  chrome.tabs.onActivated.addListener(({ windowId }) => {
    if (sessions.has(windowId)) changed(windowId)
  })
  chrome.tabs.onMoved.addListener((_id, info) => changed(info.windowId))
  chrome.tabs.onAttached.addListener((id, info) => {
    changed(info.newWindowId)
    void ready
      .then(() =>
        chrome.action.setBadgeText({ tabId: id, text: isDraftWindow(info.newWindowId) ? 'D' : '' }),
      )
      .catch(report)
  })
  chrome.tabs.onDetached.addListener((_id, info) => changed(info.oldWindowId))
  chrome.tabs.onRemoved.addListener((_id, info) => {
    if (info.isWindowClosing) closing.add(info.windowId)
    else changed(info.windowId)
  })
  chrome.windows.onRemoved.addListener((id) => {
    closing.add(id)
    void ordered(async () => {
      try {
        await stopTracking(id)
        await pauseDraftWindow(id)
        await chrome.storage.session.remove([
          'internal-window:' + id,
          'context:' + id,
          readingGroupsKey(id),
        ])
      } finally {
        closing.delete(id)
      }
    }).catch(report)
  })
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'session') return
    for (const [name, change] of Object.entries(changes)) {
      if (name.startsWith('autosave:') && !change.newValue) {
        void ordered(async () => {
          const session = sessionForWorkspace(name.slice(9))
          if (session && !(await chrome.storage.session.get(name))[name])
            await stopTracking(session.windowId)
        }).catch(report)
      }
    }
  })
}
