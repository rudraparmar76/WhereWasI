import { DRAFT_LIFETIME } from './drafts'
import { db } from '../storage/database'
import { removeSiteAccess } from './deepSettings'

export async function clearData() {
  await db.transaction('rw', db.workspaces, db.tabs, db.later, db.settings, db.drafts, async () => {
    await Promise.all([
      db.workspaces.clear(),
      db.tabs.clear(),
      db.drafts.clear(),
      db.later.clear(),
      db.settings.clear(),
    ])
  })
  await chrome.storage.session.clear()
  await removeSiteAccess()
}

export async function exportData() {
  return db.transaction(
    'r',
    db.workspaces,
    db.tabs,
    db.later,
    db.settings,
    db.drafts,
    async () => ({
      version: 1,
      drafts: await db.drafts
        .where('updatedAt')
        .above(Date.now() - DRAFT_LIFETIME)
        .toArray(),
      workspaces: await db.workspaces.toArray(),
      tabs: await db.tabs.toArray(),
      readLater: await db.later.toArray(),
      preferences: (await db.settings.get('preferences')) ?? { excludedDomains: [] },
    }),
  )
}
