import { sessionForWindow, sessionForWorkspace, startTracking, stopTracking } from './autosave'
import { db } from '../storage/database'
import { preferences } from './settings'
import { allowedUrl } from '../domain/urlPolicy'
import { showReminder } from '../browser/reminder'
import { restoreTabs } from '../browser/restoreTabs'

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
      }
    await stopTracking(live.windowId)
  }
  if (windowId !== undefined && sessionForWindow(windowId))
    throw new Error('Choose New window to keep these workspaces separate.')
  const [stored, excluded] = await Promise.all([
    db.tabs.where('workspaceId').equals(workspaceId).sortBy('position'),
    preferences(),
  ])
  const unique = new Set(
    stored.flatMap((tab) => {
      const url = allowedUrl(tab.url, excluded)
      return url ? [url.href] : []
    }),
  )
  if (!unique.size && (stored.length || windowId !== undefined))
    throw new Error('This workspace has no eligible URLs.')
  const { destination, existing, firstTabId, opened, reused, failed } = await restoreTabs(
    unique,
    windowId,
  )
  const autoSaving = windowId === undefined && failed === 0
  await db.workspaces.update(workspaceId, { status: 'frozen', lastResumedAt: Date.now() })
  if (autoSaving) await startTracking(workspaceId, destination)
  await chrome.storage.session.set({ ['context:' + destination]: workspaceId })
  const reminderFailed =
    Boolean(workspace.nextAction.trim()) &&
    !(await showReminder(workspaceId, destination, firstTabId, existing))
  return {
    focused: false,
    autoSaving,
    reminderFailed,
    opened,
    reused,
    failed,
    skipped: stored.length - opened - reused - failed,
  }
}
