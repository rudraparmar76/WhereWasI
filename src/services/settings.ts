import { db } from '../storage/database'

export const preferences = async () => (await db.settings.get('preferences'))?.excludedDomains ?? []

export async function addExclusion(input: string) {
  const domain = input.trim().toLowerCase().replace(/\.$/, '')
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(domain))
    throw new Error('Enter a hostname like example.com.')
  await db.transaction('rw', db.settings, async () => {
    const domains = await preferences()
    await db.settings.put({
      ...(await db.settings.get('preferences')),
      id: 'preferences',
      excludedDomains: [...new Set([...domains, domain])],
    })
  })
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
