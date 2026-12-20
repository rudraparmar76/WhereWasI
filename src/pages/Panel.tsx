import { TrackingControls } from '../features/capture/TrackingControls'
import { useEffect, useState } from 'react'
import { openDashboard } from '../browser/navigation'
import { useLibrary } from '../shared/useLibrary'
import { useAction } from '../shared/useAction'
import { Brand } from '../shared/Brand'
import { reopen } from '../features/resume/reopen'
import { Context } from '../features/workspaces/Context'
import { Rewind } from '../features/workspaces/Rewind'
import { ProgressMeter } from '../shared/ProgressMeter'
import { Highlights, HighlightSelection } from '../features/workspaces/Highlights'
import { SessionRecap } from '../features/workspaces/SessionRecap'

export function Panel() {
  const library = useLibrary()
  const action = useAction()
  const [selected, setSelected] = useState('')
  const [windowId, setWindowId] = useState<number>()
  useEffect(() => {
    void chrome.windows
      .getCurrent()
      .then(async (window) => {
        if (window.id === undefined) return
        setWindowId(window.id)
        const key = 'context:' + window.id
        const stored = await chrome.storage.session.get(key)
        if (typeof stored[key] === 'string') setSelected(stored[key])
      })
      .catch(
        (error) =>
          void action.act(async () => {
            throw error
          }),
      )
  }, [])
  useEffect(() => {
    if (windowId === undefined) return
    const key = 'context:' + windowId
    const change = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && key in changes)
        setSelected(typeof changes[key].newValue === 'string' ? changes[key].newValue : '')
    }
    chrome.storage.onChanged.addListener(change)
    return () => chrome.storage.onChanged.removeListener(change)
  }, [windowId])
  const workspace =
    library.workspaces.find((workspace) => workspace.id === selected) ??
    library.workspaces.find((workspace) => workspace.status !== 'archived')
  const tabs = library.tabs
    .filter((tab) => tab.workspaceId === workspace?.id)
    .sort((a, b) => a.position - b.position)
  return (
    <main className="compact panel">
      <header>
        <Brand />
        <button
          onClick={() =>
            void action.act(async () => {
              await openDashboard()
            })
          }
        >
          Dashboard ↗
        </button>
      </header>
      <h1>Task context</h1>
      {workspace ? (
        <div className="stack">
          <label>
            Workspace
            <select
              aria-label="Workspace"
              title={workspace.name}
              value={workspace.id}
              onChange={(e) => setSelected(e.target.value)}
            >
              {library.workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </label>
          <Context workspace={workspace} />
          <TrackingControls workspace={workspace} action={action} />
          <button
            className="primary"
            disabled={action.busy}
            onClick={() => void action.act(() => reopen(workspace.id, 'current'))}
          >
            Resume
          </button>
          <HighlightSelection key={workspace.id} workspace={workspace} action={action} />
          <SessionRecap workspace={workspace} tabs={tabs} later={library.later} domains={library.domains} />
          <Highlights key={'list-' + workspace.id} workspace={workspace} action={action} panel />
          <h2>Saved tabs</h2>
          <ul className="tab-list">
            {tabs.map((tab) => (
              <li key={tab.id}>
                <div className="saved-page">
                  <a href={tab.url} target="_blank" rel="noreferrer">{tab.title}</a>
                  <ProgressMeter progress={tab.progress} />
                </div>
              </li>
            ))}
          </ul>
          {library.rewindEnabled && <Rewind key={workspace.id} workspace={workspace} action={action} />}
        </div>
      ) : (
        <p>Freeze a workspace to keep its context here.</p>
      )}
      {action.feedback}
    </main>
  )
}
