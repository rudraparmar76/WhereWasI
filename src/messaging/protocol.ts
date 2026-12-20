import type { Workspace } from '../domain/types'
import type { freeze, closeSavedTabs } from '../services/capture'
import type { resume } from '../services/resume'

export type FreezeFields = Pick<Workspace, 'name' | 'description' | 'nextAction'>
export type CloseCandidate = { id: number; url: string }

export type Request =
  | { kind: 'syncHighlights'; workspaceId: string; url: string; tabId?: number }
  | { kind: 'jumpHighlight'; workspaceId: string; highlightId: string }
  | { kind: 'openReading'; itemId: string }
  | { kind: 'refreshProgress' }
  | { kind: 'restoreRewind'; workspaceId: string; url: string }
  | { kind: 'finishReading'; itemId: string; workspaceId?: string }
  | { kind: 'setDraftCapture'; enabled: boolean }
  | { kind: 'eraseDrafts' | 'clearAll' }
  | { kind: 'pauseDraft'; windowId: number }
  | { kind: 'discardDraft' | 'resumeDraft'; draftId: string }
  | { kind: 'promoteDraft'; draftId: string; name: string; nextAction: string; urls: string[] }
  | { kind: 'pause' | 'undo'; workspaceId: string }
  | { kind: 'freeze'; windowId: number; fields: FreezeFields; close: boolean; selection?: CloseCandidate[] }
  | { kind: 'resume'; workspaceId: string; windowId?: number }
  | { kind: 'closeSaved'; workspaceId: string; windowId: number; candidates: CloseCandidate[] }

export interface Results {
  syncHighlights: void
  jumpHighlight: string | undefined
  openReading: void
  refreshProgress: void
  restoreRewind: string
  finishReading: void
  setDraftCapture: void
  eraseDrafts: void
  clearAll: void
  pauseDraft: void
  discardDraft: void
  resumeDraft: void
  promoteDraft: void
  pause: void
  undo: void
  freeze: Awaited<ReturnType<typeof freeze>>
  resume: Awaited<ReturnType<typeof resume>>
  closeSaved: Awaited<ReturnType<typeof closeSavedTabs>>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function isRequest(value: unknown): value is Request {
  if (!isRecord(value)) return false
  switch (value.kind) {
    case 'syncHighlights':
      return typeof value.workspaceId === 'string' && typeof value.url === 'string' &&
        (value.tabId === undefined || Number.isInteger(value.tabId))
    case 'jumpHighlight':
      return typeof value.workspaceId === 'string' && typeof value.highlightId === 'string'
    case 'openReading':
      return typeof value.itemId === 'string'
    case 'refreshProgress':
      return true
    case 'restoreRewind':
      return typeof value.workspaceId === 'string' && typeof value.url === 'string'
    case 'finishReading':
      return (
        typeof value.itemId === 'string' &&
        (value.workspaceId === undefined || typeof value.workspaceId === 'string')
      )
    case 'setDraftCapture':
      return typeof value.enabled === 'boolean'
    case 'eraseDrafts':
    case 'clearAll':
      return true
    case 'pauseDraft':
      return Number.isInteger(value.windowId)
    case 'discardDraft':
    case 'resumeDraft':
      return typeof value.draftId === 'string'
    case 'promoteDraft':
      return (
        typeof value.draftId === 'string' &&
        typeof value.name === 'string' &&
        typeof value.nextAction === 'string' &&
        Array.isArray(value.urls) &&
        value.urls.every((u) => typeof u === 'string')
      )
    case 'freeze':
      return (
        Number.isInteger(value.windowId) &&
        (value.selection === undefined ||
          (Array.isArray(value.selection) &&
            value.selection.every(
              (tab) => isRecord(tab) && Number.isInteger(tab.id) && typeof tab.url === 'string',
            ))) &&
        typeof value.close === 'boolean' &&
        isRecord(value.fields) &&
        typeof value.fields.name === 'string' &&
        typeof value.fields.description === 'string' &&
        typeof value.fields.nextAction === 'string'
      )
    case 'pause':
    case 'undo':
      return typeof value.workspaceId === 'string'
    case 'resume':
      return (
        typeof value.workspaceId === 'string' &&
        (value.windowId === undefined || Number.isInteger(value.windowId))
      )
    case 'closeSaved':
      return (
        typeof value.workspaceId === 'string' &&
        Number.isInteger(value.windowId) &&
        Array.isArray(value.candidates) &&
        value.candidates.every(
          (tab) => isRecord(tab) && Number.isInteger(tab.id) && typeof tab.url === 'string',
        )
      )
    default:
      return false
  }
}
