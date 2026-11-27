import type { Workspace } from '../domain/types'
import { db } from '../storage/database'
import { preferences } from './settings'
import { tabAllowed } from '../domain/urlPolicy'

export async function capture(windowId: number) {
  if (!(await chrome.permissions.contains({ permissions: ['tabs'] })))
    throw new Error('Tab access is missing. Check WhereWasI in Chrome extension settings.')
  const [tabs, excluded] = await Promise.all([chrome.tabs.query({ windowId }), preferences()])
  const eligible = tabs.filter((tab) => tabAllowed(tab, excluded)).sort((a, b) => a.index - b.index)
  return {
    eligible,
    skipped: tabs.filter((tab) => !eligible.includes(tab)),
    active: tabs.find((tab) => tab.active),
  }
}

export async function freeze(
  windowId: number,
  fields: Pick<Workspace, 'name' | 'description' | 'nextAction'>,
  close: boolean,
) {
  const name = fields.name.trim()
  if (!name) throw new Error('Enter a workspace name.')
  const snapshot = await capture(windowId)
  const seen = new Set<string>()
  const unique = snapshot.eligible.filter((tab) => {
    const url = new URL(tab.pendingUrl || tab.url!).href
    if (seen.has(url)) return false
    seen.add(url)
    return true
  })
  const now = Date.now()
  const workspace: Workspace = {
    ...fields,
    id: crypto.randomUUID(),
    name,
    status: 'frozen',
    createdAt: now,
    updatedAt: now,
  }
  if (!snapshot.eligible.length) throw new Error('There are no eligible tabs in this window.')
  await db.transaction('rw', db.workspaces, db.tabs, async () => {
    await db.workspaces.add(workspace)
    await db.tabs.bulkAdd(
      unique.map((tab, position) => ({
        id: crypto.randomUUID(),
        workspaceId: workspace.id,
        url: tab.pendingUrl ?? tab.url!,
        title: tab.title || tab.pendingUrl || tab.url!,
        position,
        capturedAt: now,
      })),
    )
  })
  const candidates = close
    ? snapshot.eligible.flatMap((tab) =>
        tab.id === undefined
          ? []
          : [
              {
                id: tab.id,
                url: tab.pendingUrl ?? tab.url!,
              },
            ],
      )
    : []
  return {
    workspace,
    saved: unique.length,
    skipped: snapshot.skipped.length,
    candidates,
  }
}

export async function closeSavedTabs(
  workspaceId: string,
  windowId: number,
  candidates: { id: number; url: string }[],
) {
  const saved = new Set(
    (await db.tabs.where('workspaceId').equals(workspaceId).toArray()).map((tab) => tab.url),
  )
  const excluded = await preferences()
  const results = await Promise.allSettled(
    candidates.map(async (candidate) => {
      if (!saved.has(candidate.url)) return false
      const tab = await chrome.tabs.get(candidate.id)
      if (
        tab.windowId !== windowId ||
        !tabAllowed(tab, excluded) ||
        (tab.pendingUrl ?? tab.url) !== candidate.url
      )
        return false
      await chrome.tabs.remove(candidate.id)
      return true
    }),
  )
  return results.filter((result) => result.status === 'fulfilled' && result.value).length
}
