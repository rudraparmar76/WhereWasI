import { db } from '../storage/database'
import { defaults, originPattern, webOrigins } from '../domain/progress'
import type { ResumeOptions } from '../domain/types'
import { allowedUrl } from '../domain/urlPolicy'

export async function siteAccess() {
  const { origins = [] } = await chrome.permissions.getAll()
  return origins.filter((origin) => /^https?:\/\//.test(origin))
}

export async function deepSettings() {
  const preferences = await db.settings.get('preferences')
  return {
    options: preferences?.deepResume ?? defaults,
    excluded: preferences?.excludedDomains ?? [],
    origins: await siteAccess(),
  }
}

export function permittedPage(value: string, settings: Awaited<ReturnType<typeof deepSettings>>) {
  const url = allowedUrl(value, settings.excluded)
  if (!url) return
  const { origins } = settings
  if (origins.includes(originPattern(url)) || origins.includes(url.protocol + '//*/*')) return url
}

async function updateOptions(change: { deepResume: ResumeOptions } | { deepResumeHintDismissed: true }) {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({
      id: 'preferences', excludedDomains: [],
      ...(await db.settings.get('preferences')), ...change,
    })
  })
}

export const saveOptions = (deepResume: ResumeOptions) => updateOptions({ deepResume })
export const dismissResumeHint = () => updateOptions({ deepResumeHintDismissed: true })

// Call directly from the click or submit handler to retain the browser's user gesture.
export async function requestAccess(origins = webOrigins) {
  const granted = await chrome.permissions.request({ origins })
  // Either answer is an explicit choice. Only a skipped setup needs a reminder.
  await dismissResumeHint()
  return granted
}

export async function removeSiteAccess(origins?: string[]) {
  const granted = await siteAccess()
  const remove = granted.filter((origin) => !origins || origins.includes(origin))
  if (remove.length && !(await chrome.permissions.remove({ origins: remove })))
    throw new Error('Could not revoke site access. Check the browser’s extension settings.')
}

export async function clearProgress() {
  await db.transaction('rw', db.tabs, db.later, db.workspaces, async () => {
    await db.tabs.toCollection().modify((tab) => { delete tab.progress })
    await db.later.toCollection().modify((item) => { delete item.progress })
    await db.workspaces.toCollection().modify((workspace) => {
      for (const page of workspace.rewind ?? []) delete page.progress
    })
  })
  return 'Saved reading positions and video timestamps cleared.'
}
