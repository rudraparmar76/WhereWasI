import { useState } from 'react'
import type { SavedHighlight, Workspace } from '../../domain/types'
import { selectedPassage, changeHighlight } from '../../services/highlights'
import { command } from '../../messaging/client'
import type { useAction } from '../../shared/useAction'

type Props = { workspace: Workspace; action: ReturnType<typeof useAction> }

function NoteForm({ item, action, save, cancel, label }: {
  item: SavedHighlight; action: Props['action']; save: (note: string) => Promise<string>
  cancel: () => void; label: string
}) {
  const [note, setNote] = useState(item.note)
  return (
    <form className="stack passage" onSubmit={(event) => {
      event.preventDefault()
      void action.act(async () => {
        const message = await save(note)
        cancel()
        return message
      })
    }}>
      <blockquote>{item.quote}</blockquote>
      <label>Note (optional)
        <textarea autoFocus maxLength={1000} value={note} placeholder="Why does this matter?"
          onChange={(event) => setNote(event.target.value)} />
      </label>
      <div className="actions">
        <button className="primary" disabled={action.busy}>{label}</button>
        <button type="button" onClick={() => { action.clear(); cancel() }}>Cancel</button>
      </div>
    </form>
  )
}

export function HighlightSelection({ workspace, action }: Props) {
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof selectedPassage>>>()
  if (draft) return <NoteForm item={draft.item} action={action} label="Save highlight"
    cancel={() => setDraft(undefined)}
    save={(note) => changeHighlight(workspace.id, { ...draft.item, note }, 'save', draft.tabId)} />
  return <button className="highlight-selection" disabled={action.busy}
    onClick={() => void action.act(async () => setDraft(await selectedPassage(workspace.id)))}>
    Highlight selection
  </button>
}

function HighlightRow({ workspace, action, item }: Props & { item: SavedHighlight }) {
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  if (editing) return <NoteForm item={item} action={action} label="Save note"
    cancel={() => setEditing(false)}
    save={(note) => changeHighlight(workspace.id, { ...item, note }, 'edit')} />
  return (
    <div className="passage">
      <small title={item.url}>{item.title}</small>
      <blockquote>{item.quote}</blockquote>
      {item.note && <p>{item.note}</p>}
      <div className="actions">
        {confirm ? <>
          <button className="danger" disabled={action.busy}
            onClick={() => void action.act(() => changeHighlight(workspace.id, item, 'delete'))}>
            Confirm removal
          </button>
          <button onClick={() => setConfirm(false)}>Cancel</button>
        </> : <>
          <button disabled={action.busy} onClick={() => void action.act(() =>
            command({ kind: 'jumpHighlight', workspaceId: workspace.id, highlightId: item.id }))}>
            Jump to passage
          </button>
          <button onClick={() => setEditing(true)}>{item.note ? 'Edit note' : 'Add note'}</button>
          <button className="danger" onClick={() => setConfirm(true)}>Remove highlight</button>
        </>}
      </div>
    </div>
  )
}

export function Highlights({ workspace, action, panel }: Props & { panel?: boolean }) {
  const items = workspace.highlights ?? []
  const [open, setOpen] = useState(Boolean(panel))
  if (!items.length) return null
  return (
    <details className="editor highlights" open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Highlights · {items.length}</summary>
      {open && items.map((item) =>
        <HighlightRow key={item.id} item={item} workspace={workspace} action={action} />)}
    </details>
  )
}
