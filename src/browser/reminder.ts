export async function showReminder(
  workspaceId: string,
  destination: number,
  firstTabId: number | undefined,
  existing: chrome.tabs.Tab[],
  at: number,
) {
  const reminder = chrome.runtime.getURL('reminder.html')
  const params = new URLSearchParams({ workspace: workspaceId, at: String(at) })
  if (firstTabId !== undefined) params.set('tab', String(firstTabId))
  const url = reminder + '?' + params
  const previous = existing.find((tab) =>
    (tab.pendingUrl || tab.url || '').startsWith(reminder + '?'),
  )
  try {
    if (previous?.id !== undefined) await chrome.tabs.update(previous.id, { url, active: true })
    else await chrome.tabs.create({ windowId: destination, url, active: true })
    return true
  } catch {
    return false
  }
}
