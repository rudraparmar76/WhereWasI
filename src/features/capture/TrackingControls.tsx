import { useEffect, useState } from 'react'
import type { Workspace } from '../../domain/types'
import { pauseAutosave, undoTabRemoval } from '../../messaging/client'
import type { useAction } from '../../shared/useAction'

export function TrackingControls({
  workspace,
  action,
  compact = false,
}: {
  compact?: boolean
  workspace: Workspace
  action: ReturnType<typeof useAction>
}) {
  const [undo, setUndo] = useState(false)
  useEffect(() => {
    if (workspace.status !== 'active') return
    const key = 'autosave:' + workspace.id
    let mounted = true
    const refresh = async () => {
      const value = (await chrome.storage.session.get(key))[key] as { undo?: string } | undefined
      if (mounted) setUndo(Boolean(value?.undo))
    }
    void refresh()
    chrome.storage.session.onChanged.addListener(refresh)
    return () => {
      mounted = false
      chrome.storage.session.onChanged.removeListener(refresh)
    }
  }, [workspace.id, workspace.status])
  if (workspace.status !== 'active') return null
  return (
    <div className={compact ? 'popup-tracking' : 'capture-summary'}>
      <strong>{compact ? 'Auto-saving' : 'Auto-saving this workspace window'}</strong>
      <div className="actions">
        <button
          disabled={action.busy}
          onClick={() =>
            void action.act(async () => {
              await pauseAutosave(workspace.id)
              return 'Workspace frozen. Your window stays open.'
            })
          }
        >
          Pause auto-save
        </button>
        {undo && (
          <button
            disabled={action.busy}
            onClick={() =>
              void action.act(async () => {
                await undoTabRemoval(workspace.id)
                return 'Restored the removed tab.'
              })
            }
          >
            Undo tab removal
          </button>
        )}
      </div>
    </div>
  )
}
