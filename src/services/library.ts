import { db } from '../storage/database'
import { preferences } from './settings'

export function readLibrary() {
  return db.transaction('r', db.workspaces, db.tabs, db.later, db.settings, async () => ({
    workspaces: (await db.workspaces.toArray()).sort(
      (a, b) => (b.lastResumedAt ?? b.updatedAt) - (a.lastResumedAt ?? a.updatedAt),
    ),
    tabs: await db.tabs.toArray(),
    later: await db.later.orderBy('savedAt').reverse().toArray(),
    domains: await preferences(),
    rewindEnabled: !(await db.settings.get('preferences'))?.rewindDisabled,
  }))
}
