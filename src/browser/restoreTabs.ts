export async function restoreTabs(
  working: Set<string>,
  windowId?: number,
  reading = new Set<string>(),
) {
  const unique = new Set([...working, ...reading])
  const restored = new Map<string, number | undefined>()
  let failedWorking = 0
  let opened = 0
  let reused = 0
  let failed = 0
  let firstTabId: number | undefined
  let destination = windowId
  if (destination === undefined) {
    const first = working.values().next().value
    const created = await chrome.windows.create({ url: first, focused: true, incognito: false })
    if (created?.id === undefined) throw new Error('Chrome did not open a window.')
    firstTabId = created.tabs?.[0]?.id
    destination = created.id
    await chrome.storage.session.set({ ['internal-window:' + destination]: true })
    if (first) {
      unique.delete(first)
      restored.set(first, firstTabId)
      opened++
    }
  } else {
    const currentWindow = await chrome.windows.get(destination)
    if (currentWindow.incognito) throw new Error('Choose a regular Chrome window.')
  }
  const existing = await chrome.tabs.query({ windowId: destination })
  if (windowId === undefined) firstTabId ??= existing[0]?.id
  const open = new Map(existing.map((tab) => [tab.pendingUrl ?? tab.url, tab]))
  for (const url of unique) {
    const match = open.get(url)
    if (match) {
      reused++
      restored.set(url, match.id)
      if (working.has(url)) firstTabId ??= match.id
      continue
    }
    try {
      const tab = await chrome.tabs.create({ windowId: destination, url, active: false })
      restored.set(url, tab.id)
      if (working.has(url)) firstTabId ??= tab.id
      opened++
    } catch {
      failed++
      if (working.has(url)) failedWorking++
    }
  }
  if (unique.size > 0 && !opened && !reused) throw new Error('Chrome could not reopen these tabs.')
  if (windowId !== undefined && firstTabId !== undefined) {
    await chrome.tabs.update(firstTabId, { active: true }).catch(() => undefined)
  }
  return { destination, existing, firstTabId, opened, reused, failed, failedWorking, restored }
}
