import { db } from '../storage/database'
import { allowedUrl } from '../domain/urlPolicy'

export const preferences = async () => (await db.settings.get('preferences'))?.excludedDomains ?? []

export async function addExclusion(input: string) {
  const domain = input.trim().toLowerCase().replace(/\.$/, '')
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(domain))
    throw new Error('Enter a hostname like example.com.')
  await db.transaction('rw', db.settings, db.workspaces, db.tabs, db.later, async () => {
    const domains = await preferences()
    function clearExcluded(page: { url: string; progress?: unknown }) {
      if (!allowedUrl(page.url, [domain])) delete page.progress
    }
    await db.tabs.toCollection().modify(clearExcluded)
    await db.later.toCollection().modify(clearExcluded)
    await db.workspaces.toCollection().modify((workspace) => {
      if (workspace.highlights)
        workspace.highlights = workspace.highlights.filter((item) => allowedUrl(item.url, [domain]))
      if (workspace.rewind)
        workspace.rewind = workspace.rewind.filter((page) => allowedUrl(page.url, [domain]))
    })
    await db.settings.put({
      ...(await db.settings.get('preferences')),
      id: 'preferences',
      excludedDomains: [...new Set([...domains, domain])],
    })
  })
}

export async function setRewindEnabled(enabled: boolean) {
  await db.transaction('rw', db.settings, db.workspaces, async () => {
    await db.settings.put({
      id: 'preferences',
      excludedDomains: [],
      ...(await db.settings.get('preferences')),
      rewindDisabled: !enabled,
    })
    if (!enabled) await db.workspaces.toCollection().modify({ rewind: [] })
  })
  return enabled ? 'Rewind enabled.' : 'Rewind disabled and cleared.'
}

export async function removeExclusion(domain: string) {
  await db.transaction('rw', db.settings, async () => {
    const domains = await preferences()
    await db.settings.put({
      ...(await db.settings.get('preferences')),
      id: 'preferences',
      excludedDomains: domains.filter((value) => value !== domain),
    })
  })
}
