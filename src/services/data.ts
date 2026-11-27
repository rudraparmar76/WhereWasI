import { db } from '../storage/database'

export async function clearData() {
  await db.transaction('rw', db.workspaces, db.tabs, db.later, db.settings, async () => {
    await Promise.all([
      db.workspaces.clear(),
      db.tabs.clear(),
      db.later.clear(),
      db.settings.clear(),
    ])
  })
  await chrome.storage.session.clear()
}

export async function exportData() {
  return db.transaction('r', db.workspaces, db.tabs, db.later, db.settings, async () => ({
    version: 1,
    workspaces: await db.workspaces.toArray(),
    tabs: await db.tabs.toArray(),
    readLater: await db.later.toArray(),
    preferences: (await db.settings.get('preferences')) ?? { excludedDomains: [] },
  }))
}
