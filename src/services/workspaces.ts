import { db } from '../storage/database'
import { preferences } from './settings'
import { allowedUrl } from '../domain/urlPolicy'
import { command } from '../messaging/client'

export async function deleteWorkspace(workspaceId: string) {
  const highlights = (await db.workspaces.get(workspaceId))?.highlights
  await db.transaction('rw', db.workspaces, db.tabs, db.later, async () => {
    await db.workspaces.delete(workspaceId)
    await db.tabs.where('workspaceId').equals(workspaceId).delete()
    await db.later
      .where('workspaceId')
      .equals(workspaceId)
      .modify((item) => {
        delete item.workspaceId
        delete item.readingOnly
        delete item.nextResumeRequest
      })
  })
  await chrome.storage.session.remove('autosave:' + workspaceId)
  if (highlights?.length) await command({ kind: 'refreshProgress' })
}

export function getWorkspace(id: string) {
  return db.workspaces.get(id)
}

export async function updateWorkspace(
  id: string,
  name: string,
  description: string,
  nextAction: string,
) {
  if (!name.trim()) throw new Error('Enter a workspace name.')
  await db.workspaces.update(id, {
    name: name.trim(),
    description: description.trim(),
    nextAction: nextAction.trim(),
    updatedAt: Date.now(),
  })
}

export async function setArchived(id: string, archived: boolean) {
  await db.workspaces.update(id, { status: archived ? 'archived' : 'frozen' })
  await chrome.storage.session.remove('autosave:' + id)
}

export async function removeSavedTab(workspaceId: string, tabId: string) {
  await db.transaction('rw', db.tabs, db.workspaces, async () => {
    const tab = await db.tabs.get(tabId)
    if (tab?.workspaceId !== workspaceId) return
    await db.tabs.delete(tabId)
    await db.workspaces.update(workspaceId, { updatedAt: Date.now() })
  })
}

export async function appendSavedTab(workspaceId: string, input: string, fromRewind = false) {
  await db.transaction('rw', db.tabs, db.workspaces, db.settings, db.later, async () => {
    const url = allowedUrl(input, await preferences())
    if (!url) throw new Error('Enter an allowed HTTP or HTTPS URL.')
    const workspace = await getWorkspace(workspaceId)
    if (!workspace) throw new Error('This workspace was deleted.')
    const page = workspace.rewind?.find((item) => item.url === url.href)
    if (fromRewind && (!page || workspace.status === 'active'))
      throw new Error('This page is no longer available in Rewind.')
    const tabs = await db.tabs.where('workspaceId').equals(workspaceId).sortBy('position')
    if (tabs.some((tab) => tab.url === url.href))
      throw new Error('This URL is already saved in the workspace.')
    // Explicitly adding a working tab makes a previous Read later move reversible.
    const reading = db.later
      .where('workspaceId')
      .equals(workspaceId)
      .and((item) => item.url === url.href)
    const previous = await reading.first()
    await reading.modify((item) => {
      delete item.readingOnly
      delete item.nextResumeRequest
    })
    const now = Date.now()
    await db.tabs.add({
      id: crypto.randomUUID(),
      workspaceId,
      url: url.href,
      title: page?.title || url.hostname,
      progress: page?.progress ?? previous?.progress,
      position: (tabs.at(-1)?.position ?? -1) + 1,
      capturedAt: now,
    })
    await db.workspaces.update(workspaceId, {
      updatedAt: now,
      rewind: workspace.rewind?.filter((item) => item.url !== url.href),
    })
  })
}

export async function clearRewind(workspaceId: string) {
  await db.workspaces.update(workspaceId, { rewind: [] })
  return 'Cleared Rewind for this workspace.'
}
