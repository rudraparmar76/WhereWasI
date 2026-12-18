import type { CloseCandidate, FreezeFields, Request, Results } from './protocol'

export async function command<T extends Request>(message: T): Promise<Results[T['kind']]> {
  const reply = await chrome.runtime.sendMessage(message)
  if (!reply || reply.error) throw new Error(reply?.error || 'The extension did not respond.')
  return reply.value
}

export function requestFreeze(windowId: number, fields: FreezeFields, close: boolean, selection?: CloseCandidate[]) {
  return command({ kind: 'freeze', windowId, fields, close, selection })
}

export function requestResume(workspaceId: string, windowId?: number) {
  return command({ kind: 'resume', workspaceId, windowId })
}

export function requestTabClosure(
  workspaceId: string,
  windowId: number,
  candidates: CloseCandidate[],
) {
  return command({ kind: 'closeSaved', workspaceId, windowId, candidates })
}

export const pauseAutosave = (workspaceId: string) => command({ kind: 'pause', workspaceId })
export const undoTabRemoval = (workspaceId: string) => command({ kind: 'undo', workspaceId })

export async function markReadingDone(item: { id: string; workspaceId?: string }) {
  await command({ kind: 'finishReading', itemId: item.id, workspaceId: item.workspaceId })
  return 'Removed from Read later.'
}
