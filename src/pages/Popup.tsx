import { markReadingDone } from '../messaging/client'
import { useEffect, useState } from 'react'
import { openDashboard } from '../browser/navigation'
import { useLibrary } from '../shared/useLibrary'
import { useAction } from '../shared/useAction'
import { Brand, BUY_ME_A_COFFEE_URL } from '../shared/Brand'
import { DraftIndicator } from '../features/drafts/DraftIndicator'
import { TrackingControls } from '../features/capture/TrackingControls'
import { FreezeForm } from '../features/capture/FreezeForm'
import { LaterForm } from '../features/reading/LaterForm'
import { HighlightSelection } from '../features/workspaces/Highlights'

export function Popup() {
  const library = useLibrary()
  const action = useAction()
  const [view, setView] = useState<'home' | 'later' | 'freeze'>('home')
  const [currentId, setCurrentId] = useState<number>()
  const [contextId, setContextId] = useState('')
  const [currentUrl, setCurrentUrl] = useState('')
  const [tracked, setTracked] = useState(false)

  useEffect(() => {
    let mounted = true
    let revision = 0
    async function refresh() {
      const request = ++revision
      const window = await chrome.windows.getCurrent()
      if (window.id === undefined) return
      const contextKey = 'context:' + window.id
      const workspaceId = (await chrome.storage.session.get(contextKey))[contextKey]
      let isTracked = false
      if (typeof workspaceId === 'string') {
        const key = 'autosave:' + workspaceId
        const session = (await chrome.storage.session.get(key))[key] as
          | { windowId?: number }
          | undefined
        isTracked = session?.windowId === window.id
      }
      const [tab] = await chrome.tabs.query({ windowId: window.id, active: true })
      if (!mounted || request !== revision) return
      setCurrentUrl(tab?.pendingUrl || tab?.url || '')
      setCurrentId(window.id)
      setContextId(typeof workspaceId === 'string' ? workspaceId : '')
      setTracked(isTracked)
    }
    void refresh()
    chrome.storage.session.onChanged.addListener(refresh)
    return () => {
      mounted = false
      chrome.storage.session.onChanged.removeListener(refresh)
    }
  }, [])

  const workspace = library.workspaces.find((w) => w.id === contextId && w.status !== 'archived')
  const active = tracked && workspace?.status === 'active'
  const showWorkspace = view === 'home' && workspace
  const readingItem =
    showWorkspace &&
    library.later.find((item) => item.workspaceId === workspace.id && item.url === currentUrl)
  const later = view === 'later'

  return (
    <main className="compact toolbar-popup">
      <header>
        <Brand />
        <a
          className="coffee-link popup-coffee"
          href={BUY_ME_A_COFFEE_URL}
          target="_blank"
          rel="noreferrer"
        >
          ☕ Buy me a coffee
        </a>
      </header>
      <div className="popup-heading">
        {showWorkspace
          ? <small>{active ? 'Current workspace' : 'Last resumed here'}</small>
          : <h1>{later ? 'Save for later' : 'Freeze a task'}</h1>}
        <button
          onClick={() =>
            void action.act(async () => {
              await openDashboard()
            })
          }
        >
          Open dashboard ↗
        </button>
      </div>
      <DraftIndicator windowId={currentId} action={action} />
      {showWorkspace ? (
        <section className="popup-context" aria-label="Workspace in this window">
          <h1>{workspace.name}</h1>
          {workspace.nextAction && (
            <div className="next">
              <strong>Next action</strong>
              <span title={workspace.nextAction}>{workspace.nextAction}</span>
            </div>
          )}
          {readingItem && (
            <div className="reading-cue">
              <strong>In Read later</strong>
              <button
                title="Remove this link from Read later"
                disabled={action.busy}
                onClick={() => void action.act(() => markReadingDone(readingItem))}
              >
                Mark done
              </button>
            </div>
          )}
          {active && <TrackingControls workspace={workspace} action={action} compact />}
          {/^https?:/.test(currentUrl) && <HighlightSelection key={workspace.id} workspace={workspace} action={action} />}
        </section>
      ) : (
        <>
          {later ? (
            <LaterForm
              currentWorkspaceId={workspace?.id}
              workspaces={library.workspaces}
              action={action}
            />
          ) : (
            <FreezeForm onSaved={() => setView('home')} action={action} />
          )}
        </>
      )}
      <div className="popup-actions">
        {later ? (
          <button onClick={() => setView('home')}>
            {workspace ? 'Back to workspace' : 'Back to Freeze'}
          </button>
        ) : (
          <button onClick={() => setView('later')}>Save this link for later</button>
        )}
        <button
          disabled={currentId === undefined}
          onClick={() =>
            void action.act(async () => {
              await chrome.sidePanel.open({ windowId: currentId! })
            })
          }
        >
          Open side panel
        </button>
        {showWorkspace && !active && (
          <button onClick={() => setView('freeze')}>Freeze a new task</button>
        )}
      </div>
      {action.feedback}
    </main>
  )
}
