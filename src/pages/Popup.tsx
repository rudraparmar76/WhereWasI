import { DraftIndicator } from '../features/drafts/DraftIndicator'
import { TrackingControls } from '../features/capture/TrackingControls'
import { useEffect, useState } from 'react'
import type { Workspace } from '../domain/types'
import { openDashboard } from '../browser/navigation'
import { useLibrary } from '../shared/useLibrary'
import { useAction } from '../shared/useAction'
import { Brand } from '../shared/Brand'
import { Destination } from '../features/resume/Destination'
import { reopen } from '../features/resume/reopen'
import { FreezeForm } from '../features/capture/FreezeForm'
import { LaterForm } from '../features/reading/LaterForm'

export function Popup() {
  const library = useLibrary()
  const action = useAction()
  const [later, setLater] = useState(false)
  const [shortcutMissing, setShortcutMissing] = useState(false)
  useEffect(() => {
    void chrome.commands
      .getAll()
      .then((commands) =>
        setShortcutMissing(!commands.find((c) => c.name === '_execute_action')?.shortcut),
      )
  }, [])
  const [currentId, setCurrentId] = useState<number>()
  useEffect(() => {
    void chrome.windows.getCurrent().then((w) => setCurrentId(w.id))
  }, [])
  const [bound, setBound] = useState('')
  useEffect(() => {
    if (currentId === undefined) return
    let mounted = true
    async function refresh() {
      const entries = await chrome.storage.session.get(null)
      const item = Object.entries(entries).find(
        ([key, value]) =>
          key.startsWith('autosave:') &&
          (value as { windowId?: number } | undefined)?.windowId === currentId,
      )
      if (mounted) setBound(item?.[0].slice(9) ?? '')
    }
    void refresh()
    chrome.storage.session.onChanged.addListener(refresh)
    return () => {
      mounted = false
      chrome.storage.session.onChanged.removeListener(refresh)
    }
  }, [currentId])
  const active = library.workspaces.find((w) => w.id === bound && w.status === 'active')
  const [saved, setSaved] = useState<Workspace>()
  const recent = saved ?? library.workspaces.find((item) => item.status === 'frozen')
  const [destination, setDestination] = useState('new')
  return (
    <main className="compact">
      <header>
        <Brand />
        <button
          onClick={() =>
            void action.act(async () => {
              await openDashboard()
            })
          }
        >
          Open dashboard ↗
        </button>
      </header>
      <DraftIndicator windowId={currentId} action={action} />
      <h1>{later ? 'Save for later' : active?.name || 'Freeze a task'}</h1>
      {later ? (
        <LaterForm workspaces={library.workspaces} action={action} />
      ) : active ? (
        <TrackingControls workspace={active} action={action} />
      ) : (
        <FreezeForm onSaved={setSaved} action={action} />
      )}
      <button className="secondary full" onClick={() => setLater(!later)}>
        {later ? 'Back to Freeze' : 'Save this link for later'}
      </button>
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
      {shortcutMissing && (
        <p>
          The toolbar shortcut is unassigned.{' '}
          <button
            onClick={() =>
              void action.act(async () => {
                await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })
              })
            }
          >
            Set shortcut
          </button>
        </p>
      )}
      {recent && !later && (
        <div className="resume-row">
          <Destination value={destination} set={setDestination} />
          <button
            disabled={action.busy}
            onClick={() => void action.act(() => reopen(recent.id, destination))}
          >
            Resume {recent.name}
          </button>
        </div>
      )}
      {action.feedback}
    </main>
  )
}
