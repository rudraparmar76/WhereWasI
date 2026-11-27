import { useState } from 'react'
import type { Workspace, SavedTab } from '../../domain/types'
import { updateWorkspace, removeSavedTab, appendSavedTab } from '../../services/workspaces'
import { useAction } from '../../shared/useAction'

export function WorkspaceEditor({
  workspace,
  tabs,
  action,
}: {
  workspace: Workspace
  tabs: SavedTab[]
  action: ReturnType<typeof useAction>
}) {
  const [name, setName] = useState(workspace.name)
  const [note, setNote] = useState(workspace.description)
  const [next, setNext] = useState(workspace.nextAction)
  const [url, setUrl] = useState('')
  return (
    <div className="editor stack">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void action.act(async () => {
            await updateWorkspace(workspace.id, name, note, next)
            return 'Workspace updated.'
          })
        }}
      >
        <label>
          Workspace name
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Context note
          <textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <label>
          Next action
          <input value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <button disabled={action.busy}>Save changes</button>
      </form>
      {workspace.status !== 'active' && (
        <>
          <ul className="tab-list">
            {tabs.map((tab) => (
              <li key={tab.id}>
                <a href={tab.url} target="_blank" rel="noreferrer">
                  {tab.title}
                </a>
                <button
                  aria-label={'Remove ' + tab.title}
                  disabled={action.busy}
                  onClick={() =>
                    void action.act(async () => {
                      await removeSavedTab(workspace.id, tab.id)
                      return 'Tab removed.'
                    })
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              void action.act(async () => {
                await appendSavedTab(workspace.id, url)
                setUrl('')
                return 'Tab added.'
              })
            }}
          >
            <label>
              Tab URL
              <input
                type="url"
                value={url}
                required
                placeholder="https://example.com"
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
            <button disabled={action.busy}>Append tab</button>
          </form>
        </>
      )}
    </div>
  )
}
