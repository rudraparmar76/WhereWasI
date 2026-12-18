import { suggestWorkspaceName } from '../../domain/title'
import { useEffect, useState, type FormEvent } from 'react'
import type { Workspace } from '../../domain/types'
import { capture } from '../../services/capture'
import { suggestContext } from '../../services/suggestContext'
import { errorText } from '../../shared/format'
import { requestFreeze, requestTabClosure } from '../../messaging/client'
import { useAction } from '../../shared/useAction'
import { TabPicker, tabUrl } from './TabPicker'

export function FreezeForm({
  onSaved,
  action,
}: {
  onSaved: (workspace: Workspace) => void
  action: ReturnType<typeof useAction>
}) {
  const [windowId, setWindowId] = useState<number>()
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof capture>>>()
  const [customName, setName] = useState<string>()
  const [note, setNote] = useState('')
  const [next, setNext] = useState('')
  const [selection, setSelection] = useState<Set<string>>()
  const [topic, setTopic] = useState('')
  const selected = snapshot?.eligible.filter((tab) => !selection || selection.has(tabUrl(tab))) ?? []
  const name = customName ?? (topic || suggestWorkspaceName(note, next))
  const [receipt, setReceipt] = useState<Awaited<ReturnType<typeof requestFreeze>>>()
  const [close, setClose] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [suggesting, setSuggesting] = useState(false)
  const [suggestNote, setSuggestNote] = useState('')
  useEffect(() => {
    void (async () => {
      const window = await chrome.windows.getCurrent()
      if (window.id === undefined || window.incognito)
        throw new Error('Open WhereWasI in a regular Chrome window.')
      setWindowId(window.id)
      const snapshot = await capture(window.id)
      setSnapshot(snapshot)
    })().catch((error) => setLoadError(errorText(error)))
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (windowId === undefined) return
    await action.act(async () => {
      const result = await requestFreeze(
        windowId,
        { name, description: note.trim(), nextAction: next.trim() },
        close,
        selection ? selected.map((tab) => ({ id: tab.id!, url: tabUrl(tab) })) : undefined,
      )
      if (close) setReceipt(result)
      else onSaved(result.workspace)
      setClose(false)
      return `Saved ${result.saved} tabs · Skipped ${result.skipped}`
    })
  }
  if (receipt && windowId !== undefined) {
    const done = async () => {
      setReceipt(undefined)
      onSaved(receipt.workspace)
      setSelection(undefined)
      setTopic('')
      setSnapshot(await capture(windowId))
    }
    return (
      <section className="card stack" aria-label="Saved workspace">
        <h2>{receipt.workspace.name} saved</h2>
        <p>Your {receipt.candidates.length} captured tabs are still open.</p>
        <button
          className="primary"
          disabled={action.busy}
          onClick={() =>
            void action.act(async () => {
              const closed = await requestTabClosure(
                receipt.workspace.id,
                windowId,
                receipt.candidates,
              )
              await done()
              return 'Closed ' + closed + ' of ' + receipt.candidates.length + ' saved tabs.'
            })
          }
        >
          Close saved tabs
        </button>
        <button disabled={action.busy} onClick={() => void action.act(done)}>
          Keep tabs open
        </button>
      </section>
    )
  }
  return (
    <form onSubmit={submit} className="stack">
      <div className="capture-summary">
        {loadError ? (
          <span role="alert">{loadError}</span>
        ) : snapshot ? (
          <>
            <strong>{snapshot.active?.title || 'Current window'}</strong>
            <span>
              {snapshot.eligible.length} eligible · {snapshot.skipped.length} skipped
            </span>
            {snapshot.eligible.length > 0 && (
              <TabPicker
                tabs={snapshot.eligible}
                selection={selection}
                onChange={(urls, label) => {
                  setSelection(urls)
                  setTopic(label?.slice(0, 160) ?? '')
                  setSuggestNote('')
                }}
              />
            )}
            {snapshot.skipped.length > 0 && (
              <details>
                <summary>Skipped tabs</summary>
                <ul>
                  {snapshot.skipped.map((tab) => (
                    <li key={tab.id}>{tab.title || tab.url || 'Restricted page'}</li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          'Checking this window…'
        )}
      </div>
      <label>
        Workspace name
        <input
          placeholder="What task are you pausing?"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={160}
        />
      </label>
      {!name &&
        snapshot?.active?.title &&
        selected.some((tab) => tab.id === snapshot.active?.id) && (
          <button type="button" onClick={() => setName(snapshot.active!.title!.slice(0, 160))}>
            Use current page title
          </button>
        )}
      {selected.length > 0 && (
        <div className="actions">
          <button
            type="button"
            disabled={suggesting || action.busy}
            onClick={() => {
              setSuggesting(true)
              void suggestContext(
                selected.map((tab) => ({
                  title: tab.title || '',
                  url: tab.pendingUrl || tab.url || '',
                })),
              )
                .then((suggestion) => {
                  if (!customName && suggestion.name) setName(suggestion.name)
                  if (!note.trim() && suggestion.description) setNote(suggestion.description)
                  if (!next.trim() && suggestion.nextAction) setNext(suggestion.nextAction)
                  setSuggestNote('Suggested locally from your open tabs.')
                })
                .finally(() => setSuggesting(false))
            }}
          >
            {suggesting ? 'Suggesting…' : 'Suggest context'}
          </button>
          {suggestNote && <small>{suggestNote}</small>}
        </div>
      )}
      <label>
        Where you left off
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What were you working on?"
        />
      </label>
      <label>
        Next action
        <input
          value={next}
          onChange={(e) => setNext(e.target.value)}
          placeholder="What will you do first?"
        />
      </label>
      <label className="inline">
        <input type="checkbox" checked={close} onChange={(e) => setClose(e.target.checked)} /> Close
        captured tabs after saving
      </label>
      <button className="primary" disabled={action.busy || !selected.length}>
        Freeze workspace
      </button>
    </form>
  )
}
