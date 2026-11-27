import { db } from '../storage/database'
import { preferences } from './settings'
import { allowedUrl } from '../domain/urlPolicy'
import { showReminder } from '../browser/reminder'
import { restoreTabs } from '../browser/restoreTabs'

export async function resume(workspaceId: string, windowId?: number) {
  const workspace = await db.workspaces.get(workspaceId)
  if (!workspace) throw new Error('This workspace was deleted.')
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
  if (!unique.size) throw new Error('This workspace has no eligible URLs.')
  const { destination, existing, firstTabId, opened, reused, failed } = await restoreTabs(
    unique,
    windowId,
  )
  await db.workspaces.update(workspaceId, { status: 'active', lastResumedAt: Date.now() })
  await chrome.storage.session.set({ ['context:' + destination]: workspaceId })
  const reminderFailed =
    Boolean(workspace.nextAction.trim()) &&
    !(await showReminder(workspaceId, destination, firstTabId, existing))
  return {
    reminderFailed,
    opened,
    reused,
    failed,
    skipped: stored.length - opened - reused - failed,
  }
}
