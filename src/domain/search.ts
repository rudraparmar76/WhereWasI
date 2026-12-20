import type { Later, SavedTab, Workspace } from './types'

export const sections = [
  'All workspaces',
  'Active',
  'Frozen',
  'Archived',
  'Read later',
  'Recent drafts',
  'Settings',
] as const
export type Section = (typeof sections)[number]

export function filterLibrary(
  section: Section,
  query: string,
  workspaces: Workspace[],
  tabs: SavedTab[],
  later: Later[],
) {
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  function matches(fields: string[]) {
    return tokens.every((token) => fields.some((field) => field.toLowerCase().includes(token)))
  }

  const tabFields = new Map<string, string[]>()
  for (const tab of tabs) {
    const fields = tabFields.get(tab.workspaceId) ?? []
    fields.push(tab.url, tab.title)
    tabFields.set(tab.workspaceId, fields)
  }
  const filtered = workspaces.filter((workspace) => {
    const inSection =
      section === 'All workspaces'
        ? workspace.status !== 'archived'
        : workspace.status === section.toLowerCase()
    return (
      inSection &&
      matches([
        workspace.name,
        workspace.description,
        workspace.nextAction,
        ...(workspace.highlights ?? []).flatMap((item) => [item.quote, item.note, item.title, item.url]),
        ...(workspace.rewind ?? []).flatMap((page) => [page.title, page.url]),
        ...(tabFields.get(workspace.id) ?? []),
      ])
    )
  })
  return { filtered, reading: later.filter((item) => matches([item.title, item.url])) }
}
