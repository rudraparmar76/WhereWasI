import { useState } from 'react'
import { useLibrary } from '../shared/useLibrary'
import { SessionRecap } from '../features/workspaces/SessionRecap'

export function Reminder() {
  const library = useLibrary()
  const [error, setError] = useState('')
  const params = new URLSearchParams(location.search)
  const workspace = library.workspaces.find((item) => item.id === params.get('workspace'))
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
      {workspace && <SessionRecap workspace={workspace} tabs={library.tabs} later={library.later}
        domains={library.domains} returnAt={Number(params.get('at')) || workspace.updatedAt} />}
      {(error || library.error) && <p role="alert">{error || library.error}</p>}
      {library.loaded && !workspace && <p>This workspace is no longer in your library.</p>}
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
