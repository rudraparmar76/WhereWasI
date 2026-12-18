import type { RewindPage, SavedTab } from './types'
import { allowedUrl } from './urlPolicy'

export function updateRewind(
  history: RewindPage[],
  removed: SavedTab[],
  working: Set<string>,
  excluded: string[],
  now: number,
) {
  const candidates = [
    ...removed.map(({ url, title, progress }) => ({ url, title, progress, removedAt: now })),
    ...history,
  ]
  const seen = new Set(working)
  const pages: RewindPage[] = []
  for (const page of candidates) {
    if (seen.has(page.url) || !allowedUrl(page.url, excluded)) continue
    seen.add(page.url)
    pages.push(page)
    if (pages.length === 20) break
  }
  return pages
}
