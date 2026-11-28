import { db } from '../storage/database'
import { readWindowSnapshot } from '../browser/windowSnapshot'
import { restoreTabs } from '../browser/restoreTabs'
import { allowedUrl } from '../domain/urlPolicy'
import { preferences } from '../services/settings'
import {
  convertDraft,
  DRAFT_LIFETIME,
  draftsEnabled,
  getRecentDraft,
  saveDraftSnapshot,
  setDraftPreference,
} from '../services/drafts'

interface Binding {
  id: string
  pending: boolean
}
const windows = new Map<number, Binding>()
const prefix = 'draft-window:'
export const expiryAlarm = 'wherewasi-draft-expiry'
export const isDraftWindow = (windowId: number) => windows.has(windowId)
const key = (windowId: number) => prefix + windowId

async function badge(windowId: number, text: string) {
  const tabs = await chrome.tabs.query({ windowId }).catch(() => [])
  await Promise.allSettled(
    tabs.flatMap((tab) =>
      tab.id === undefined ? [] : [chrome.action.setBadgeText({ tabId: tab.id, text })],
    ),
  )
}

async function bind(windowId: number, binding: Binding) {
  await chrome.storage.session.set({ [key(windowId)]: binding })
  windows.set(windowId, binding)
  await badge(windowId, 'D')
}

export async function pauseDraftWindow(windowId: number) {
  if (!windows.has(windowId)) return
  windows.delete(windowId)
  await chrome.storage.session.remove(key(windowId))
  await badge(windowId, '')
}

export async function enrollDraftWindow(window: chrome.windows.Window) {
  if (
    window.id === undefined ||
    window.incognito ||
    window.type !== 'normal' ||
    windows.has(window.id) ||
    !(await draftsEnabled())
  )
    return
  // Resume registers the workspace's context before Chrome's queued window-created event is handled.
  if (
    (await chrome.storage.session.get('internal-window:' + window.id))[
      'internal-window:' + window.id
    ]
  )
    return
  await bind(window.id, { id: crypto.randomUUID(), pending: true })
}

export async function syncDraft(windowId: number, closing: () => boolean) {
  const binding = windows.get(windowId)
  if (!binding || closing()) return
  const snapshot = await readWindowSnapshot(windowId)
  if (!snapshot || closing()) return
  const saved = await saveDraftSnapshot(binding.id, snapshot.urls, binding.pending, closing)
  if (saved && binding.pending) {
    binding.pending = false
    await chrome.storage.session.set({ [key(windowId)]: binding })
    await scheduleExpiry()
  }
}

async function detachDraft(id: string) {
  for (const [windowId, binding] of windows) if (binding.id === id) await pauseDraftWindow(windowId)
}

export async function setDraftCapture(enabled: boolean) {
  await setDraftPreference(enabled)
  if (!enabled) for (const windowId of [...windows.keys()]) await pauseDraftWindow(windowId)
}

export async function discardDraft(id: string) {
  await db.drafts.delete(id)
  await detachDraft(id)
}

export async function eraseDrafts() {
  await db.drafts.clear()
  for (const windowId of [...windows.keys()]) await pauseDraftWindow(windowId)
  await chrome.alarms.clear(expiryAlarm)
}

export async function promoteDraft(id: string, name: string, nextAction: string, urls: string[]) {
  await convertDraft(id, name, nextAction, urls)
  await detachDraft(id)
}

export async function releaseFrozenDraft(windowId: number) {
  const binding = windows.get(windowId)
  if (binding) await discardDraft(binding.id)
}

export async function resumeDraft(id: string) {
  const draft = await getRecentDraft(id)
  for (const [windowId, binding] of windows) {
    if (
      binding.id === id &&
      (await chrome.windows.update(windowId, { focused: true }).catch(() => undefined))
    ) {
      await db.drafts.update(id, { updatedAt: Date.now() })
      return
    }
  }
  const excluded = await preferences()
  const urls = new Set(draft.pages.filter((p) => allowedUrl(p.url, excluded)).map((p) => p.url))
  if (!urls.size) throw new Error('There are no eligible pages to resume.')
  const result = await restoreTabs(urls)
  if (result.failed)
    throw new Error('Some pages could not be reopened. Your saved draft is still available.')
  await db.drafts.update(id, { updatedAt: Date.now() })
  if (await draftsEnabled()) await bind(result.destination, { id, pending: false })
}

async function scheduleExpiry() {
  const oldest = await db.drafts.orderBy('updatedAt').first()
  if (oldest)
    await chrome.alarms.create(expiryAlarm, {
      when: Math.max(Date.now() + 1000, oldest.updatedAt + DRAFT_LIFETIME),
    })
  else await chrome.alarms.clear(expiryAlarm)
}

export async function pruneDrafts() {
  const expired = await db.drafts
    .where('updatedAt')
    .belowOrEqual(Date.now() - DRAFT_LIFETIME)
    .primaryKeys()
  await db.drafts.bulkDelete(expired)
  for (const id of expired) await detachDraft(id)
  await scheduleExpiry()
}

export async function initializeDrafts(open: Set<number | undefined>) {
  const enabled = await draftsEnabled()
  for (const [name, value] of Object.entries(await chrome.storage.session.get(null))) {
    if (!name.startsWith(prefix)) continue
    const windowId = Number(name.slice(prefix.length))
    const binding = value as Binding
    if (enabled && open.has(windowId) && (binding.pending || (await db.drafts.get(binding.id))))
      windows.set(windowId, binding)
    else {
      await chrome.storage.session.remove(name)
      if (open.has(windowId)) await badge(windowId, '')
    }
  }
  await pruneDrafts()
}
