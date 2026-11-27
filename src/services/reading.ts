import type { Later } from '../domain/types'
import { db } from '../storage/database'
import { preferences } from './settings'
import { tabAllowed } from '../domain/urlPolicy'

export async function saveLater(tab: chrome.tabs.Tab, workspaceId?: string) {
  if (!tabAllowed(tab, await preferences())) throw new Error('This page is excluded or restricted.')
  await db.later.add({
    id: crypto.randomUUID(),
    url: tab.pendingUrl ?? tab.url!,
    title: tab.title || tab.pendingUrl || tab.url!,
    workspaceId: workspaceId || undefined,
    tags: [],
    savedAt: Date.now(),
    status: 'unread',
  })
}

export function assignReadingLink(itemId: string, workspaceId: string) {
  return db.later.update(itemId, { workspaceId: workspaceId || undefined })
}

export function setReadStatus(itemId: string, status: Later['status']) {
  return db.later.update(itemId, { status })
}

export function deleteReadingLink(itemId: string) {
  return db.later.delete(itemId)
}
