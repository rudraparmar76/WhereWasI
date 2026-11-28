import { db } from '../storage/database'
import type { Draft, DraftPage } from '../domain/types'
import { allowedUrl } from '../domain/urlPolicy'
import { preferences } from './settings'

export const DRAFT_LIFETIME = 7 * 24 * 60 * 60 * 1000
export const draftsEnabled = async () =>
  Boolean((await db.settings.get('preferences'))?.draftsEnabled)

export async function setDraftPreference(enabled: boolean) {
  await db.transaction('rw', db.settings, async () => {
    const old = await db.settings.get('preferences')
    await db.settings.put({
      id: 'preferences',
      excludedDomains: [],
      ...old,
      draftsEnabled: enabled,
    })
  })
}

export async function saveDraftSnapshot(
  id: string,
  urls: Map<string, string>,
  pending: boolean,
  closing: () => boolean,
) {
  return db.transaction('rw', db.drafts, db.settings, async () => {
    const old = await db.drafts.get(id)
    if (old && old.updatedAt <= Date.now() - DRAFT_LIFETIME) return false
    if ((!old && (!pending || !urls.size)) || !(await draftsEnabled()) || closing()) return false
    const previous = new Map(old?.pages.map((p) => [p.url, p.title]))
    const pages: DraftPage[] = [...urls].map(([url, title]) => ({
      url,
      title: title || previous.get(url) || url,
    }))
    if (
      old &&
      pages.length === old.pages.length &&
      pages.every((p, i) => p.url === old.pages[i].url && p.title === old.pages[i].title)
    )
      return true
    const now = Date.now()
    await db.drafts.put({ id, createdAt: old?.createdAt ?? now, updatedAt: now, pages })
    return true
  })
}

export async function getRecentDraft(id: string): Promise<Draft> {
  const draft = await db.drafts.get(id)
  if (!draft || draft.updatedAt <= Date.now() - DRAFT_LIFETIME)
    throw new Error('This draft has expired or was discarded.')
  return draft
}

export async function convertDraft(
  id: string,
  name: string,
  nextAction: string,
  selected: string[],
) {
  if (!name.trim()) throw new Error('Enter a workspace name.')
  await db.transaction('rw', db.drafts, db.workspaces, db.tabs, db.settings, async () => {
    const draft = await getRecentDraft(id)
    const excluded = await preferences()
    const wanted = new Set(selected)
    const pages = draft.pages.filter((p) => wanted.has(p.url) && allowedUrl(p.url, excluded))
    if (!pages.length) throw new Error('Select at least one eligible page.')
    const workspaceId = crypto.randomUUID()
    const now = Date.now()
    await db.workspaces.add({
      id: workspaceId,
      name: name.trim(),
      description: '',
      nextAction: nextAction.trim(),
      status: 'frozen',
      createdAt: now,
      updatedAt: now,
    })
    await db.tabs.bulkAdd(
      pages.map((p, position) => ({
        ...p,
        id: crypto.randomUUID(),
        workspaceId,
        position,
        capturedAt: now,
      })),
    )
    await db.drafts.delete(id)
  })
}

export const listRecentDrafts = async () =>
  (
    await db.drafts
      .where('updatedAt')
      .above(Date.now() - DRAFT_LIFETIME)
      .reverse()
      .toArray()
  ).filter((d) => d.pages.length)
