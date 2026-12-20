import type { SavedHighlight } from '../domain/types'
import { allowedUrl } from '../domain/urlPolicy'
import { db } from '../storage/database'
import { deepSettings, permittedPage } from './deepSettings'
import { command } from '../messaging/client'
import { pageHighlights } from '../browser/pageHighlights'

export async function selectedPassage(workspaceId: string) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const settings = await deepSettings()
  const url = tab?.url
  if (!url || tab.pendingUrl || tab.incognito || tab.id === undefined || !allowedUrl(url, settings.excluded))
    throw new Error('Select text in a regular, non-excluded web page first.')
  if (!permittedPage(url, settings))
    throw new Error('Allow this site under Dashboard → Settings → Deep Resume to use highlights.')
  const sessionKey = 'autosave:' + workspaceId
  const bindingKey = 'progress:' + tab.id
  const contextKey = 'context:' + tab.windowId
  const bindings = await chrome.storage.session.get([sessionKey, bindingKey, contextKey])
  const session = bindings[sessionKey] as { windowId: number } | undefined
  const binding = bindings[bindingKey] as { workspaceId?: string; url: string } | undefined
  const owner = binding?.url === url ? binding.workspaceId : undefined
  const current = bindings[contextKey]
  if ((owner && owner !== workspaceId) ||
      (current && current !== workspaceId && (await chrome.storage.session.get('autosave:' + current))['autosave:' + current]))
    throw new Error('This page belongs to another workspace. Switch to that workspace first.')
  const saved = await db.tabs.where('workspaceId').equals(workspaceId).and((t) => t.url === url).first()
    ?? await db.later.where('workspaceId').equals(workspaceId).and((t) => t.url === url).first()
  if (!saved || (session && session.windowId !== tab.windowId && owner !== workspaceId))
    throw new Error('Open a saved page in the selected workspace first.')
  const [{ result } = {}] = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, func: pageHighlights, args: [{ mode: 'capture', url }],
  })
  if (!result || typeof result === 'string') throw new Error(result || 'Could not read this selection.')
  const now = Date.now()
  const item: SavedHighlight = {
    ...result, title: saved.title, url, id: crypto.randomUUID(), note: '', createdAt: now, updatedAt: now,
  }
  return { item, tabId: tab.id }
}

export async function changeHighlight(
  workspaceId: string, item: SavedHighlight, change: 'save' | 'edit' | 'delete', tabId?: number,
) {
  if (change === 'save' && !permittedPage(item.url, await deepSettings()))
    throw new Error('This page is no longer approved.')
  await db.transaction('rw', db.workspaces, db.settings, async () => {
    const workspace = await db.workspaces.get(workspaceId)
    if (!workspace) throw new Error('Workspace deleted.')
    if (!allowedUrl(item.url, (await db.settings.get('preferences'))?.excludedDomains ?? []))
      throw new Error('This site is excluded.')
    const items = workspace.highlights ?? []
    const existing = items.find((entry) => entry.id === item.id)
    if (change === 'save') {
      if (items.some((entry) => entry.url === item.url && entry.quote === item.quote &&
        (entry.offset === item.offset || (entry.occurrences === 1 && item.occurrences === 1) ||
          (entry.before === item.before && entry.after === item.after))))
        throw new Error('Already highlighted. You can edit its note in the side panel.')
      if (items.length >= 100) throw new Error('This workspace has 100 highlights. Remove one to save another.')
    } else if (!existing) throw new Error('This highlight was removed.')
    const highlights = items.filter((entry) => entry.id !== item.id)
    const now = Date.now()
    if (change !== 'delete') highlights.unshift({ ...(existing ?? item), note: item.note.trim(), updatedAt: now })
    await db.workspaces.update(workspaceId, { highlights, updatedAt: now })
  })
  await command({ kind: 'syncHighlights', workspaceId, url: item.url, tabId })
  return change === 'delete' ? 'Highlight removed.' : change === 'edit' ? 'Note updated.' : 'Highlight saved.'
}
