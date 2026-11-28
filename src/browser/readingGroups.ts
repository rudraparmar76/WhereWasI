// Store only groups created by WhereWasI. A user-created group can have the same name.
export const readingGroupsKey = (windowId: number) => 'reading-groups:' + windowId
const title = 'Read later'

export async function groupRestoredReading(
  workspaceId: string,
  windowId: number,
  tabIds: number[],
) {
  if (!tabIds.length) return
  const tabs = await chrome.tabs.query({ windowId })
  const eligible = tabs.filter(
    (tab) => tab.id !== undefined && tabIds.includes(tab.id) && !tab.pinned && tab.groupId === -1,
  )
  if (!eligible.length) return
  const ids = eligible.map((tab) => tab.id!) as [number, ...number[]]
  const key = readingGroupsKey(windowId)
  const groups = (await chrome.storage.session.get(key))[key] as Record<string, number> | undefined
  const previous = groups?.[workspaceId]
  if (previous !== undefined) {
    const group = await chrome.tabGroups.get(previous).catch(() => undefined)
    if (group?.windowId === windowId && group.title === title) {
      await chrome.tabs.group({ groupId: previous, tabIds: ids })
      return
    }
  }
  const id = await chrome.tabs.group({ tabIds: ids, createProperties: { windowId } })
  await chrome.tabGroups.update(id, { title, color: 'cyan' })
  await chrome.storage.session.set({ [key]: { ...groups, [workspaceId]: id } })
}

export async function ungroupFinishedReading(workspaceId: string, url: string) {
  const entries = await chrome.storage.session.get(null)
  for (const [key, value] of Object.entries(entries)) {
    if (!key.startsWith('reading-groups:')) continue
    const id = (value as Record<string, number>)[workspaceId]
    if (id === undefined) continue
    const group = await chrome.tabGroups.get(id).catch(() => undefined)
    if (group?.title !== title) continue
    const tabs = await chrome.tabs.query({ groupId: id })
    const ids = tabs.filter((tab) => (tab.pendingUrl || tab.url) === url).map((tab) => tab.id!)
    if (ids.length) await chrome.tabs.ungroup(ids as [number, ...number[]])
  }
}
