import type { Later } from '../domain/types'
import { db } from '../storage/database'
import { preferences } from './settings'
import { tabAllowed } from '../domain/urlPolicy'
import { deepSettings } from './deepSettings'
import { measure } from './progress'

function matchingLinks(url: string, workspaceId?: string) {
  return workspaceId
    ? db.later
        .where('workspaceId')
        .equals(workspaceId)
        .and((item) => item.url === url)
    : db.later.filter((item) => !item.workspaceId && item.url === url)
}

// Call inside the same transaction as the reading entry so auto-save sees the move atomically.
async function removeWorkingUrl(workspaceId: string, url: string) {
  const workspace = await db.workspaces.get(workspaceId)
  if (!workspace) throw new Error('This workspace was deleted.')
  await db.tabs
    .where('workspaceId')
    .equals(workspaceId)
    .and((tab) => tab.url === url)
    .delete()
  await db.workspaces.update(workspaceId, {
    updatedAt: Date.now(),
    rewind: workspace.rewind?.filter((page) => page.url !== url),
  })
}

async function storeReadingLink(item: Later) {
  const matches = await matchingLinks(item.url, item.workspaceId).toArray()
  const working = item.workspaceId ? await db.tabs.where('workspaceId').equals(item.workspaceId)
    .and((tab) => tab.url === item.url).first() : undefined
  const merged = {
    ...item,
    progress: item.progress ?? working?.progress ?? matches[0]?.progress,
    tags: [...new Set([...item.tags, ...matches.flatMap((link) => link.tags)])],
  }
  await db.later.put(merged)
  await db.later.bulkDelete(matches.filter((link) => link.id !== item.id).map((link) => link.id))
  if (item.workspaceId && item.readingOnly) await removeWorkingUrl(item.workspaceId, item.url)
}

export async function saveLater(tab: chrome.tabs.Tab, workspaceId?: string, openOnce = false) {
  const progress = await measure(tab, await deepSettings())
  await db.transaction('rw', db.later, db.tabs, db.workspaces, db.settings, async () => {
    const url = tabAllowed(tab, await preferences())
    if (!url) throw new Error('This page is excluded or restricted.')
    const existing = await matchingLinks(url.href, workspaceId).first()
    await storeReadingLink({
      id: existing?.id ?? crypto.randomUUID(),
      url: url.href,
      title: tab.title || existing?.title || url.href,
      progress,
      workspaceId: workspaceId || undefined,
      readingOnly: workspaceId ? true : undefined,
      nextResumeRequest: workspaceId && openOnce ? crypto.randomUUID() : undefined,
      tags: existing?.tags ?? [],
      savedAt: existing?.savedAt ?? Date.now(),
      status: existing?.status ?? 'unread',
    })
  })
}

export async function assignReadingLink(itemId: string, workspaceId: string) {
  await db.transaction('rw', db.later, db.tabs, db.workspaces, async () => {
    const item = await db.later.get(itemId)
    if (!item || item.workspaceId === (workspaceId || undefined)) return
    await storeReadingLink({
      ...item,
      workspaceId: workspaceId || undefined,
      readingOnly: workspaceId ? true : undefined,
      nextResumeRequest: undefined,
    })
  })
}

export async function setOpenOnNextResume(itemId: string, checked: boolean) {
  await db.transaction('rw', db.later, db.tabs, db.workspaces, async () => {
    const item = await db.later.get(itemId)
    if (!item?.workspaceId) throw new Error('Assign this link to a workspace first.')
    if (checked && !item.readingOnly) await removeWorkingUrl(item.workspaceId, item.url)
    await db.later.update(itemId, {
      readingOnly: checked || item.readingOnly,
      nextResumeRequest: checked ? crypto.randomUUID() : undefined,
    })
  })
}

export function setReadStatus(itemId: string, status: Later['status']) {
  return db.later.update(itemId, { status })
}
