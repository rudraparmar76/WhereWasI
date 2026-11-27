import { useEffect, useState } from 'react'
import type { Workspace } from '../domain/types'
import { getWorkspace } from '../services/workspaces'

export function Reminder() {
  const [workspace, setWorkspace] = useState<Workspace>()
  const [error, setError] = useState('')
  const params = new URLSearchParams(location.search)
  useEffect(() => {
    void getWorkspace(params.get('workspace') || '')
      .then((item) => {
        if (item) setWorkspace(item)
        else setError('This workspace is no longer in your library.')
      })
      .catch(() => setError('Could not load this workspace.'))
  }, [])
  async function proceed() {
    const current = await chrome.tabs.getCurrent()
    if (current?.id === undefined) return
    const targetId = Number(params.get('tab'))
    const target = targetId ? await chrome.tabs.get(targetId).catch(() => undefined) : undefined
    if (target && target.windowId === current.windowId && target.id !== undefined) {
      await chrome.tabs.update(target.id, { active: true })
    }
    await chrome.tabs.remove(current.id)
  }
  return (
    <main className="reminder card stack">
      <div className="brand">WhereWasI</div>
      <h1>{workspace?.name || 'Resume workspace'}</h1>
      {workspace?.status === 'active' && <p>Saving tab changes in this workspace window.</p>}
      {workspace?.description && <p className="note">{workspace.description}</p>}
      {workspace?.nextAction && (
        <div className="next">
          <strong>Next action</strong>
          <span>{workspace.nextAction}</span>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        autoFocus
        className="primary"
        onClick={() => void proceed().catch(() => setError('Close this tab to continue.'))}
      >
        Continue to task
      </button>
    </main>
  )
}
