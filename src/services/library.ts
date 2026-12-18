import { db } from '../storage/database'

export function readLibrary() {
  return db.transaction('r', db.workspaces, db.tabs, db.later, db.settings, async () => ({
    workspaces: (await db.workspaces.toArray()).sort(
      (a, b) => (b.lastResumedAt ?? b.updatedAt) - (a.lastResumedAt ?? a.updatedAt),
    ),
    tabs: await db.tabs.toArray(),
    later: await db.later.orderBy('savedAt').reverse().toArray(),
    ...await libraryPreferences(),
  }))
}

async function libraryPreferences() {
  const settings = await db.settings.get('preferences')
  return {
    domains: settings?.excludedDomains ?? [],
    rewindEnabled: !settings?.rewindDisabled,
    suggestDeepResume: !settings?.deepResumeHintDismissed,
  }
}
