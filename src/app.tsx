import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { liveQuery } from 'dexie'
import { allowedUrl, capture, clearData, db, deleteWorkspace, exportData, id, preferences, saveLater, type Later, type SavedTab, type Workspace } from './model'
import { closeSavedTabs, freeze, resume } from './commands'
import './style.css'

const date = (n: number) => new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)
const dashboard = () => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })

function useLibrary() {
  const [library, setLibrary] = useState({ workspaces: [] as Workspace[], tabs: [] as SavedTab[], later: [] as Later[], domains: [] as string[] })
  const [error, setError] = useState('')
  useEffect(() => {
    const subscription = liveQuery(() => db.transaction('r', db.workspaces, db.tabs, db.later, db.settings, async () => ({
      workspaces: (await db.workspaces.toArray()).sort((a, b) => (b.lastResumedAt ?? b.updatedAt) - (a.lastResumedAt ?? a.updatedAt)),
      tabs: await db.tabs.toArray(), later: await db.later.orderBy('savedAt').reverse().toArray(), domains: await preferences(),
    }))).subscribe({ next: setLibrary, error: error => setError(errorText(error)) })
    return () => subscription.unsubscribe()
  }, [])
  return { ...library, error }
}

function useAction() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  async function act(operation: () => Promise<string | void>) {
    if (busy) return
    setBusy(true)
    setMessage('')
    setError(false)
    try { setMessage(await operation() || '') }
    catch (error) { setError(true); setMessage(errorText(error)) }
    finally { setBusy(false) }
  }
  return { busy, act, feedback: <p className={error ? 'feedback error' : 'feedback'} role={error ? 'alert' : 'status'}>{message}</p> }
}

function Brand() {
  return <div className="brand"><span className="mark" aria-hidden="true">↶</span>WhereWasI</div>
}

function Destination({ value, set }: { value: string; set: (value: string) => void }) {
  return <select aria-label="Resume destination" value={value} onChange={e => set(e.target.value)}>
    <option value="new">New window</option><option value="current">Current window</option>
  </select>
}

async function reopen(workspaceId: string, destination: string) {
  const current = destination === 'current' ? await chrome.windows.getCurrent() : undefined
  if (current && current.id === undefined) throw new Error('Chrome did not find the current window.')
  const result = await resume(workspaceId, current?.id)
  return `Opened ${result.opened} · Reused ${result.reused} · Skipped ${result.skipped} · Failed ${result.failed}${result.reminderFailed ? " · Open the side panel to see your next action." : ""}`
}

function FreezeForm({ onSaved, action }: { onSaved: (workspace: Workspace) => void; action: ReturnType<typeof useAction> }) {
  const [windowId, setWindowId] = useState<number>()
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof capture>>>()
  const [customName, setName] = useState<string>()
  const [note, setNote] = useState('')
  const [next, setNext] = useState('')
  const name = customName ?? (note.trim() || next.trim()).split(/[.!?](?:\s|$)|\n/)[0].slice(0, 160).trim()
  const [receipt, setReceipt] = useState<Awaited<ReturnType<typeof freeze>>>()
  const [close, setClose] = useState(false)
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    void (async () => {
      const window = await chrome.windows.getCurrent()
      if (window.id === undefined || window.incognito) throw new Error('Open WhereWasI in a regular Chrome window.')
      setWindowId(window.id)
      const snapshot = await capture(window.id)
      setSnapshot(snapshot)
    })().catch(error => setLoadError(errorText(error)))
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (windowId === undefined) return
    await action.act(async () => {
      const result = await freeze(windowId, { name, description: note.trim(), nextAction: next.trim() }, close)
      if (close) setReceipt(result)
      else onSaved(result.workspace)
      setClose(false)
      return `Saved ${result.saved} tabs · Skipped ${result.skipped}`
    })
  }
  if (receipt && windowId !== undefined) {
    const done = () => { setReceipt(undefined); onSaved(receipt.workspace) }
    return <section className="card stack" aria-label="Saved workspace">
      <h2>{receipt.workspace.name} saved</h2><p>Your {receipt.saved} captured tabs are still open.</p>
      <button className="primary" disabled={action.busy} onClick={() => void action.act(async () => {
        const closed = await closeSavedTabs(receipt.workspace.id, windowId, receipt.candidates)
        done()
        return 'Closed ' + closed + ' of ' + receipt.saved + ' saved tabs.'
      })}>Close saved tabs</button>
      <button disabled={action.busy} onClick={done}>Keep tabs open</button>
    </section>
  }
  return <form onSubmit={submit} className="stack">
    <div className="capture-summary">
      {loadError ? <span role="alert">{loadError}</span> : snapshot ? <>
        <strong>{snapshot.active?.title || 'Current window'}</strong><span>{snapshot.eligible.length} eligible · {snapshot.skipped.length} skipped</span>
        {snapshot.eligible.length > 0 && <details><summary>Preview eligible tabs</summary><ol>{snapshot.eligible.map(tab => <li key={tab.id}>{tab.title || tab.pendingUrl || tab.url}</li>)}</ol></details>}
        {snapshot.skipped.length > 0 && <details><summary>Skipped tabs</summary><ul>{snapshot.skipped.map(tab => <li key={tab.id}>{tab.title || tab.url || 'Restricted page'}</li>)}</ul></details>}
      </> : 'Checking this window…'}
    </div>
    <label>Workspace name<input placeholder="What task are you pausing?" required value={name} onChange={e => setName(e.target.value)} maxLength={160} /></label>
    {!name && snapshot?.active?.title && snapshot.eligible.some(tab => tab.id === snapshot.active?.id) && <button type="button" onClick={() => setName(snapshot.active!.title!.slice(0, 160))}>Use current page title</button>}
    <label>Where you left off<input value={note} onChange={e => setNote(e.target.value)} placeholder="What were you working on?" /></label>
    <label>Next action<input value={next} onChange={e => setNext(e.target.value)} placeholder="What will you do first?" /></label>
    <label className="inline"><input type="checkbox" checked={close} onChange={e => setClose(e.target.checked)} /> Close captured tabs after saving</label>
    <button className="primary" disabled={action.busy || !snapshot?.eligible.length}>Freeze workspace</button>
  </form>
}

function LaterForm({ workspaces, action }: { workspaces: Workspace[]; action: ReturnType<typeof useAction> }) {
  const [tab, setTab] = useState<chrome.tabs.Tab>()
  const [workspace, setWorkspace] = useState('')
  const [loadError, setLoadError] = useState('')
  useEffect(() => { void chrome.tabs.query({ currentWindow: true, active: true }).then(tabs => setTab(tabs[0])).catch(error => setLoadError(errorText(error))) }, [])
  return <form className="stack" onSubmit={event => {
    event.preventDefault()
    if (tab) void action.act(async () => { await saveLater(tab, workspace); return 'Saved to Read later.' })
  }}>
    {loadError && <p role="alert">{loadError}</p>}
    <div className="capture-summary"><strong>{tab?.title || 'Current page'}</strong><span className="url">{tab?.pendingUrl ?? tab?.url}</span></div>
    <Assignment workspaces={workspaces} selected={workspace} change={setWorkspace} />
    <button className="primary" disabled={!tab || action.busy}>Save link</button>
  </form>
}

function Assignment({ workspaces, selected, change }: { workspaces: Workspace[]; selected?: string; change: (id: string) => void }) {
  return <label>Workspace<select aria-label="Workspace" value={selected ?? ''} onChange={e => change(e.target.value)}>
    <option value="">Unassigned</option>{workspaces.map(workspace => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
  </select></label>
}

function Popup() {
  const library = useLibrary()
  const action = useAction()
  const [later, setLater] = useState(false)
  const [shortcutMissing, setShortcutMissing] = useState(false)
  useEffect(() => {
    void chrome.commands.getAll().then(commands => setShortcutMissing(!commands.find(c => c.name === '_execute_action')?.shortcut))
  }, [])
  const [currentId, setCurrentId] = useState<number>()
  useEffect(() => { void chrome.windows.getCurrent().then(w => setCurrentId(w.id)) }, [])
  const [saved, setSaved] = useState<Workspace>()
  const recent = saved ?? library.workspaces.find(item => item.status === 'frozen')
  const [destination, setDestination] = useState('new')
  return <main className="compact">
    <header><Brand /><button onClick={() => void action.act(async () => { await dashboard() })}>Open dashboard ↗</button></header>
    <h1>{later ? 'Save for later' : 'Freeze a task'}</h1>
    {later ? <LaterForm workspaces={library.workspaces} action={action} /> : <FreezeForm onSaved={setSaved} action={action} />}
    <button className="secondary full" onClick={() => setLater(!later)}>{later ? 'Back to Freeze' : 'Save this link for later'}</button>
    <button disabled={currentId === undefined} onClick={() => void action.act(async () => { await chrome.sidePanel.open({ windowId: currentId! }) })}>Open side panel</button>
    {shortcutMissing && <p>The toolbar shortcut is unassigned. <button onClick={() => void action.act(async () => { await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }) })}>Set shortcut</button></p>}
    {recent && !later && <div className="resume-row"><Destination value={destination} set={setDestination} /><button disabled={action.busy} onClick={() => void action.act(() => reopen(recent.id, destination))}>Resume {recent.name}</button></div>}
    {action.feedback}
  </main>
}

function Context({ workspace }: { workspace: Workspace }) {
  return <>
    {workspace.description && <p className="note">{workspace.description}</p>}
    {workspace.nextAction && <div className="next"><strong>Next action</strong><span>{workspace.nextAction}</span></div>}
  </>
}

function WorkspaceEditor({ workspace, tabs, domains, action }: { workspace: Workspace; tabs: SavedTab[]; domains: string[]; action: ReturnType<typeof useAction> }) {
  const [name, setName] = useState(workspace.name)
  const [note, setNote] = useState(workspace.description)
  const [next, setNext] = useState(workspace.nextAction)
  const [url, setUrl] = useState('')
  return <div className="editor stack">
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      void action.act(async () => {
        if (!name.trim()) throw new Error('Enter a workspace name.')
        await db.workspaces.update(workspace.id, { name: name.trim(), description: note.trim(), nextAction: next.trim(), updatedAt: Date.now() })
        return 'Workspace updated.'
      })
    }}>
      <label>Workspace name<input required value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Context note<textarea value={note} onChange={e => setNote(e.target.value)} /></label>
      <label>Next action<input value={next} onChange={e => setNext(e.target.value)} /></label>
      <button disabled={action.busy}>Save changes</button>
    </form>
    <ul className="tab-list">{tabs.map(tab => <li key={tab.id}><a href={tab.url} target="_blank" rel="noreferrer">{tab.title}</a>
      <button aria-label={'Remove ' + tab.title} disabled={action.busy} onClick={() => void action.act(async () => {
        await db.transaction('rw', db.tabs, db.workspaces, async () => {
          await db.tabs.delete(tab.id)
          await db.workspaces.update(workspace.id, { updatedAt: Date.now() })
        })
        return 'Tab removed.'
      })}>Remove</button></li>)}</ul>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      void action.act(async () => {
        const parsed = allowedUrl(url, domains)
        if (!parsed) throw new Error('Enter an allowed HTTP or HTTPS URL.')
        await db.transaction('rw', db.tabs, db.workspaces, async () => {
          if (!(await db.workspaces.get(workspace.id))) throw new Error('This workspace was deleted.')
          const stored = await db.tabs.where('workspaceId').equals(workspace.id).sortBy('position')
          const now = Date.now()
          await db.tabs.add({ id: id(), workspaceId: workspace.id, url: parsed.href, title: parsed.hostname, position: (stored.at(-1)?.position ?? -1) + 1, capturedAt: now })
          await db.workspaces.update(workspace.id, { updatedAt: now })
        })
        setUrl('')
        return 'Tab added.'
      })
    }}>
      <label>Tab URL<input type="url" value={url} required placeholder="https://example.com" onChange={e => setUrl(e.target.value)} /></label>
      <button disabled={action.busy}>Append tab</button>
    </form>
  </div>
}

function LaterRow({ item, workspaces, action }: { item: Later; workspaces: Workspace[]; action: ReturnType<typeof useAction> }) {
  return <article className="later-row">
    <div><a className="later-title" href={item.url} target="_blank" rel="noreferrer">{item.title}</a><small>{item.status === 'read' ? 'Read' : 'Unread'} · {date(item.savedAt)}</small><span className="url">{item.url}</span></div>
    <Assignment workspaces={workspaces} selected={item.workspaceId} change={workspaceId => void action.act(async () => {
      await db.later.update(item.id, { workspaceId: workspaceId || undefined })
      return 'Assignment updated.'
    })} />
    <div className="actions"><button disabled={action.busy} onClick={() => void action.act(async () => {
      await db.later.update(item.id, { status: item.status === 'read' ? 'unread' : 'read' })
    })}>{item.status === 'read' ? 'Mark unread' : 'Mark read'}</button>
    <button className="danger" disabled={action.busy} onClick={() => void action.act(async () => { await db.later.delete(item.id); return 'Link deleted.' })}>Delete link</button></div>
  </article>
}

function WorkspaceCard({ workspace, library, action, destination }: { workspace: Workspace; library: ReturnType<typeof useLibrary>; action: ReturnType<typeof useAction>; destination: string }) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const tabs = library.tabs.filter(tab => tab.workspaceId === workspace.id).sort((a, b) => a.position - b.position)
  const later = library.later.filter(item => item.workspaceId === workspace.id)
  return <article className="card">
    <div className="card-heading"><span className={'status ' + workspace.status}>{workspace.status}</span><small>Saved {date(workspace.updatedAt)}</small></div>
    <h2>{workspace.name}</h2>
    <Context workspace={workspace} />
    <div className="metadata">{tabs.length} {tabs.length === 1 ? 'tab' : 'tabs'}{workspace.lastResumedAt && ' · Resumed ' + date(workspace.lastResumedAt)}</div>
    <div className="actions">
      <button className="primary" disabled={action.busy} onClick={() => void action.act(() => reopen(workspace.id, destination))}>Resume</button>
      <button onClick={() => setEditing(!editing)} aria-expanded={editing}>{editing ? 'Done editing' : 'Edit'}</button>
      <button disabled={action.busy} onClick={() => void action.act(async () => {
        await db.workspaces.update(workspace.id, { status: workspace.status === 'archived' ? 'frozen' : 'archived' })
        return workspace.status === 'archived' ? 'Workspace moved to Frozen.' : 'Workspace archived.'
      })}>{workspace.status === 'archived' ? 'Unarchive' : 'Archive'}</button>
      <button className="danger" onClick={() => setConfirmDelete(!confirmDelete)}>Delete</button>
    </div>
    {confirmDelete && <div className="confirm"><p>Delete this workspace and its saved tabs? Reading links will become unassigned.</p><button className="danger" disabled={action.busy} onClick={() => void action.act(async () => { await deleteWorkspace(workspace.id); return 'Workspace deleted.' })}>Confirm delete</button> <button onClick={() => setConfirmDelete(false)}>Cancel</button></div>}
    {editing ? <WorkspaceEditor workspace={workspace} tabs={tabs} domains={library.domains} action={action} /> : tabs.length > 0 && <details className="editor"><summary>View tabs</summary><ul className="tab-list">{tabs.map(tab => <li key={tab.id}><a href={tab.url} target="_blank" rel="noreferrer">{tab.title}</a></li>)}</ul></details>}
    {later.length > 0 && <details className="editor"><summary>Read later · {later.length}</summary>{later.map(item => <LaterRow key={item.id} item={item} workspaces={library.workspaces} action={action} />)}</details>}
  </article>
}

function Settings({ domains, action }: { domains: string[]; action: ReturnType<typeof useAction> }) {
  const [domain, setDomain] = useState('')
  const [confirm, setConfirm] = useState(false)
  return <div className="settings">
    <section className="card stack">
      <h2>Excluded websites</h2>
      <p>Exclude a domain and its subdomains from capture and restore.</p>
      <form className="stack" onSubmit={e => {
        e.preventDefault()
        void action.act(async () => {
          const candidate = domain.trim().toLowerCase().replace(/\.$/, '')
          if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(candidate)) throw new Error('Enter a hostname like example.com.')
          await db.settings.put({ id: 'preferences', excludedDomains: [...new Set([...domains, candidate])] })
          setDomain('')
          return 'Exclusion saved.'
        })
      }}>
        <label>Domain<input required placeholder="example.com" value={domain} onChange={e => setDomain(e.target.value)} /></label>
        <button disabled={action.busy}>Add exclusion</button>
      </form>
      <ul className="tab-list">{domains.map(value => <li key={value}><span>{value}</span><button disabled={action.busy} onClick={() => void action.act(async () => {
        await db.settings.put({ id: 'preferences', excludedDomains: domains.filter(domain => domain !== value) })
      })}>Remove</button></li>)}</ul>
    </section>
    <section className="card stack">
      <h2>Your data</h2><p>Saved workspaces and reading links are stored in this Chrome profile.</p>
      <div className="actions"><button disabled={action.busy} onClick={() => void action.act(async () => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(await exportData(), null, 2)], { type: 'application/json' }))
        const link = document.createElement('a')
        link.href = url
        link.download = 'wherewasi-export.json'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      })}>Export JSON</button><button className="danger" onClick={() => setConfirm(true)}>Delete all data</button></div>
      {confirm && <div className="confirm"><p>Permanently delete every workspace, reading link, and exclusion?</p><button className="danger" disabled={action.busy} onClick={() => void action.act(async () => {
        await clearData()
        setConfirm(false)
        return 'All saved data deleted.'
      })}>Confirm delete all</button> <button onClick={() => setConfirm(false)}>Cancel</button></div>}
    </section>
  </div>
}

const sections = ['All workspaces', 'Active', 'Frozen', 'Archived', 'Read later', 'Settings'] as const

function Dashboard() {
  const library = useLibrary()
  const action = useAction()
  const [section, setSection] = useState<typeof sections[number]>('All workspaces')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [destination, setDestination] = useState('new')
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const matches = (fields: string[]) => tokens.every(token => fields.some(field => field.toLowerCase().includes(token)))
  const filtered = library.workspaces.filter(workspace => {
    const inSection = section === 'All workspaces' ? workspace.status !== 'archived' : workspace.status === section.toLowerCase()
    return inSection && matches([workspace.name, workspace.description, workspace.nextAction, ...library.tabs.filter(tab => tab.workspaceId === workspace.id).flatMap(tab => [tab.url, tab.title])])
  })
  const reading = library.later.filter(item => matches([item.title, item.url]))
  let content: ReactNode
  if (section === 'Settings') content = <Settings domains={library.domains} action={action} />
  else if (section === 'Read later') content = <div className="reading">{reading.length ? reading.map(item => <LaterRow key={item.id} item={item} workspaces={library.workspaces} action={action} />) : <p className="empty">{query ? 'No reading links match your search.' : 'Save a link from the toolbar to see it here.'}</p>}</div>
  else content = <div className="cards">{filtered.length ? filtered.map(workspace => <WorkspaceCard key={workspace.id} workspace={workspace} library={library} action={action} destination={destination} />) : <p className="empty">{query ? 'No workspaces match your search.' : section === 'All workspaces' ? 'Freeze your first workspace to save your tabs and next action.' : 'No ' + section.toLowerCase() + ' workspaces.'}</p>}</div>
  return <div className="shell">
    <aside className="sidebar"><Brand /><nav aria-label="Library">{sections.map(item => <button key={item} aria-current={section === item ? 'page' : undefined} onClick={() => { setSection(item); setQuery('') }}>{item}</button>)}</nav><span className="local">● Stored on this device</span></aside>
    <main className="library">
      <header className="library-header"><div><span className="eyebrow">YOUR LIBRARY</span><h1>{section}</h1></div><button className="primary" onClick={() => setCreating(!creating)} aria-expanded={creating}>{creating ? 'Cancel freeze' : '+ Freeze workspace'}</button></header>
      {creating && <section className="card create"><FreezeForm action={action} onSaved={() => { setCreating(false); setSection('Frozen'); setQuery('') }} /></section>}
      {section !== 'Settings' && <div className="toolbar"><input type="search" aria-label="Search library" placeholder={section === 'Read later' ? 'Search reading links…' : 'Search names, notes, and tabs…'} value={query} onChange={e => setQuery(e.target.value)} />{section !== 'Read later' && <Destination value={destination} set={setDestination} />}</div>}
      {library.error && <p role="alert">{library.error}</p>}
      {action.feedback}{content}
    </main>
  </div>
}

function Panel() {
  const library = useLibrary()
  const action = useAction()
  const [selected, setSelected] = useState('')
  const [windowId, setWindowId] = useState<number>()
  useEffect(() => {
    void chrome.windows.getCurrent().then(async window => {
      if (window.id === undefined) return
      setWindowId(window.id)
      const key = 'context:' + window.id
      const stored = await chrome.storage.session.get(key)
      if (typeof stored[key] === 'string') setSelected(stored[key])
    }).catch(error => void action.act(async () => { throw error }))
  }, [])
  useEffect(() => {
    if (windowId === undefined) return
    const key = 'context:' + windowId
    const change = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && key in changes) setSelected(typeof changes[key].newValue === 'string' ? changes[key].newValue : '')
    }
    chrome.storage.onChanged.addListener(change)
    return () => chrome.storage.onChanged.removeListener(change)
  }, [windowId])
  const workspace = library.workspaces.find(workspace => workspace.id === selected) ?? library.workspaces.find(workspace => workspace.status !== 'archived')
  const tabs = library.tabs.filter(tab => tab.workspaceId === workspace?.id).sort((a, b) => a.position - b.position)
  return <main className="compact panel">
    <header><Brand /><button onClick={() => void action.act(async () => { await dashboard() })}>Dashboard ↗</button></header>
    <h1>Task context</h1>
    {workspace ? <div className="stack">
      <label>Workspace<select aria-label="Workspace" value={workspace.id} onChange={e => setSelected(e.target.value)}>{library.workspaces.map(workspace => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>
      <Context workspace={workspace} />
      <button className="primary" disabled={action.busy} onClick={() => void action.act(() => reopen(workspace.id, 'current'))}>Resume</button>
      <h2>Saved tabs</h2>
      <ul className="tab-list">{tabs.map(tab => <li key={tab.id}><a href={tab.url} target="_blank" rel="noreferrer">{tab.title}</a></li>)}</ul>
    </div> : <p>Freeze a workspace to keep its context here.</p>}
    {action.feedback}
  </main>
}

const view = document.body.dataset.view
createRoot(document.getElementById('root')!).render(view === 'popup' ? <Popup /> : view === 'panel' ? <Panel /> : <Dashboard />)

