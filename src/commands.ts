import type { closeSavedTabs as closeTask, freeze as freezeTask, resume as resumeTask } from './model'

async function command<T>(message: object): Promise<T> {
  const reply = await chrome.runtime.sendMessage(message)
  if (!reply || reply.error) throw new Error(reply?.error || 'The extension did not respond.')
  return reply.value
}

export const freeze: typeof freezeTask = (windowId, fields, close) =>
  command({ kind: 'freeze', windowId, fields, close })
export const resume: typeof resumeTask = (workspaceId, windowId) =>
  command({ kind: 'resume', workspaceId, windowId })


export const closeSavedTabs: typeof closeTask = (workspaceId, windowId, candidates) =>
  command({ kind: 'closeSaved', workspaceId, windowId, candidates })
