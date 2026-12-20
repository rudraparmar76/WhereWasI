import { groupRestoredReading } from '../browser/readingGroups'
import { sessionForWindow, sessionForWorkspace, startTracking, stopTracking } from './autosave'
import { db } from '../storage/database'
import { preferences } from './settings'
import { allowedUrl } from '../domain/urlPolicy'
import { showReminder } from '../browser/reminder'
import { restoreTabs } from '../browser/restoreTabs'
import { needsRecap, sessionRecap } from '../domain/recap'
import { bindRestored } from '../background/deepResume'

export async function resume(workspaceId: string, windowId?: number) {
  const workspace = await db.workspaces.get(workspaceId)
  if (!workspace) throw new Error('This workspace was deleted.')
  const live = sessionForWorkspace(workspaceId)
  if (live) {
    const focused =
      workspace.status === 'active' &&
      (await chrome.windows.update(live.windowId, { focused: true }).catch(() => undefined))
    if (focused)
      return {
        focused: true,
        autoSaving: true,
        reminderFailed: false,
        opened: 0,
        reused: 0,
        failed: 0,
        skipped: 0,
        readingCount: 0,
      }
    await stopTracking(live.windowId)
  }
  if (windowId !== undefined && sessionForWindow(windowId))
    throw new Error('Choose New window to keep these workspaces separate.')
  const [stored, reading, excluded] = await db.transaction(
    'r',
    db.tabs,
    db.later,
    db.settings,
    () =>
      Promise.all([
        db.tabs.where('workspaceId').equals(workspaceId).sortBy('position'),
        db.later.where('workspaceId').equals(workspaceId).toArray(),
        preferences(),
      ]),
  )
  const readingOnly = new Set(reading.filter((item) => item.readingOnly).map((item) => item.url))
  const unique = new Set(
    stored.flatMap((tab) => {
      const url = allowedUrl(tab.url, excluded)
      return url && !readingOnly.has(url.href) ? [url.href] : []
    }),
  )
  const queued = reading.filter((item) => item.nextResumeRequest)
  const readingUrls = new Set(
    queued.flatMap((item) => {
      const url = allowedUrl(item.url, excluded)
      return url ? [url.href] : []
    }),
  )
  if (
    !unique.size &&
    !readingUrls.size &&
    (stored.length || (windowId !== undefined && !readingOnly.size))
  )
    throw new Error('This workspace has no eligible URLs.')
  const { destination, existing, firstTabId, opened, reused, failed, failedWorking, restored } =
    await restoreTabs(unique, windowId, readingUrls)
  // Only acknowledge the request that actually opened or reused its URL. A new request may have arrived mid-resume.
  await db.transaction('rw', db.later, async () => {
    for (const item of queued) {
      if (restored.has(item.url)) {
        await db.later
          .where('id')
          .equals(item.id)
          .and(
            (current) =>
              current.workspaceId === workspaceId &&
              current.nextResumeRequest === item.nextResumeRequest,
          )
          .modify((current) => {
            delete current.nextResumeRequest
          })
      }
    }
  })
  const restoredReading = [...readingUrls].filter((url) => restored.has(url))
  const readingTabIds = restoredReading.flatMap((url) => restored.get(url) ?? [])
  // Grouping can fail while the tab strip is being edited. The reading entry and successful restore still stand.
  await groupRestoredReading(workspaceId, destination, readingTabIds).catch(() => undefined)
  const autoSaving = windowId === undefined && failedWorking === 0
  const last = stored.find((tab) => tab.id === workspace.lastFocusedTabId)
  const target = last && unique.has(last.url) ? restored.get(last.url) : undefined
  if (target !== undefined && target !== firstTabId)
    await chrome.tabs.update(target, { active: true }).catch(() => undefined)
  await db.workspaces.update(workspaceId, { status: 'frozen', lastResumedAt: Date.now() })
  if (autoSaving) await startTracking(workspaceId, destination)
  await chrome.storage.session.set({ ['context:' + destination]: workspaceId })
  await bindRestored(restored, destination, workspaceId, autoSaving).catch(() => undefined)
  const { at } = sessionRecap(workspace, stored, reading, excluded)
  const reminderFailed = needsRecap(workspace, at, Date.now()) &&
    !(await showReminder(workspaceId, destination, target ?? firstTabId, existing, at))
  return {
    readingCount: restoredReading.length,
    focused: false,
    autoSaving,
    reminderFailed,
    opened,
    reused,
    failed,
    skipped: stored.length + queued.length - opened - reused - failed,
  }
}
