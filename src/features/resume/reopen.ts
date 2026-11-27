import { requestResume } from '../../messaging/client'

export async function reopen(workspaceId: string, destination: string) {
  const current = destination === 'current' ? await chrome.windows.getCurrent() : undefined
  if (current && current.id === undefined)
    throw new Error('Chrome did not find the current window.')
  const result = await requestResume(workspaceId, current?.id)
  return `Opened ${result.opened} · Reused ${result.reused} · Skipped ${result.skipped} · Failed ${result.failed}${result.reminderFailed ? ' · Open the side panel to see your next action.' : ''}`
}
