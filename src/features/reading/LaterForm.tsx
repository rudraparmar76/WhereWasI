import { useEffect, useState } from 'react'
import type { Workspace } from '../../domain/types'
import { saveLater } from '../../services/reading'
import { errorText } from '../../shared/format'
import { useAction } from '../../shared/useAction'
import { Assignment } from './Assignment'

export function LaterForm({
  workspaces,
  currentWorkspaceId,
  action,
}: {
  currentWorkspaceId?: string
  workspaces: Workspace[]
  action: ReturnType<typeof useAction>
}) {
  const [tab, setTab] = useState<chrome.tabs.Tab>()
  const [selection, setSelection] = useState<string>()
  const workspace = selection ?? currentWorkspaceId ?? ''
  const [openOnce, setOpenOnce] = useState(false)
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    void chrome.tabs
      .query({ currentWindow: true, active: true })
      .then((tabs) => setTab(tabs[0]))
      .catch((error) => setLoadError(errorText(error)))
  }, [])
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        if (tab)
          void action.act(async () => {
            await saveLater(tab, workspace, openOnce)
            return 'Saved to Read later.'
          })
      }}
    >
      {loadError && <p role="alert">{loadError}</p>}
      <div className="capture-summary">
        <strong>{tab?.title || 'Current page'}</strong>
        <span className="url">{tab?.pendingUrl ?? tab?.url}</span>
      </div>
      <Assignment
        workspaces={workspaces}
        selected={workspace}
        change={(id) => {
          setSelection(id)
          setOpenOnce(false)
        }}
      />
      {workspace && (
        <>
          <small>Moves this page from the workspace’s working tabs to Read later.</small>
          <label className="inline">
            <input
              type="checkbox"
              checked={openOnce}
              onChange={(event) => setOpenOnce(event.target.checked)}
            />
            Open on next resume
          </label>
        </>
      )}
      <button className="primary" disabled={!tab || action.busy}>
        Save link
      </button>
    </form>
  )
}
