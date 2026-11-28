import { useState } from 'react'
import type { Draft } from '../../domain/types'
import { command } from '../../messaging/client'
import { listRecentDrafts } from '../../services/drafts'
import type { useAction } from '../../shared/useAction'
import { useDraftQuery } from './useDraftQuery'

type Props = { action: ReturnType<typeof useAction>; onSaved: () => void }

function DraftCard({ draft, action, onSaved }: Props & { draft: Draft }) {
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [name, setName] = useState('')
  const [nextAction, setNext] = useState('')
  const label = new Date(draft.createdAt).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  function edit() {
    setSelected(new Set(draft.pages.map((p) => p.url)))
    setEditing(true)
  }
  return (
    <article className="card stack">
      <h2>{label}</h2>
      <span>
        {draft.pages.length} {draft.pages.length === 1 ? 'page' : 'pages'}
      </span>
      {editing ? (
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault()
            void action.act(async () => {
              await command({
                kind: 'promoteDraft',
                draftId: draft.id,
                name,
                nextAction,
                urls: [...selected],
              })
              onSaved()
              return 'Draft saved as a frozen workspace.'
            })
          }}
        >
          <label>
            Workspace name
            <input
              required
              autoFocus
              maxLength={160}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Next action
            <input value={nextAction} onChange={(e) => setNext(e.target.value)} />
          </label>
          <fieldset>
            <legend>Pages to save</legend>
            {draft.pages.map((p) => (
              <label className="inline" key={p.url}>
                <input
                  type="checkbox"
                  checked={selected.has(p.url)}
                  onChange={(e) => {
                    const updated = new Set(selected)
                    if (e.target.checked) updated.add(p.url)
                    else updated.delete(p.url)
                    setSelected(updated)
                  }}
                />
                <span>
                  {p.title}
                  <small className="url">{p.url}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="actions">
            <button className="primary" disabled={action.busy || !selected.size || !name.trim()}>
              Save workspace
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <ul className="tab-list">
            {draft.pages.map((p) => (
              <li key={p.url}>
                <span>
                  {p.title}
                  <small className="url">{p.url}</small>
                </span>
              </li>
            ))}
          </ul>
          <div className="actions">
            <button
              className="primary"
              disabled={action.busy}
              onClick={() =>
                void action.act(async () => {
                  await command({ kind: 'resumeDraft', draftId: draft.id })
                  return 'Draft resumed.'
                })
              }
            >
              Resume draft
            </button>
            <button onClick={edit}>Save as workspace</button>
            <button
              className="danger"
              disabled={action.busy}
              onClick={() =>
                void action.act(async () => {
                  await command({ kind: 'discardDraft', draftId: draft.id })
                  return 'Draft discarded.'
                })
              }
            >
              Discard
            </button>
          </div>
        </>
      )}
    </article>
  )
}

export function RecentDrafts(props: Props) {
  const { value, error } = useDraftQuery(listRecentDrafts)
  if (error) return <p role="alert">{error}</p>
  if (!value) return <p>Loading drafts…</p>
  return (
    <div className="cards">
      {value.length ? (
        value.map((d) => <DraftCard key={d.id} draft={d} {...props} />)
      ) : (
        <p className="empty">No recent drafts. Manage window drafts in Settings.</p>
      )}
    </div>
  )
}
