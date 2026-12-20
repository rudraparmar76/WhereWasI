import { RecentDrafts } from '../features/drafts/RecentDrafts'
import { sections, filterLibrary, type Section } from '../domain/search'
import { useEffect, useState, type ReactNode } from 'react'
import { ResumeHint } from '../features/resume/ResumeHint'
import { useLibrary } from '../shared/useLibrary'
import { useAction } from '../shared/useAction'
import { Brand, BUY_ME_A_COFFEE_URL } from '../shared/Brand'
import { Destination } from '../features/resume/Destination'
import { FreezeForm } from '../features/capture/FreezeForm'
import { LaterRow } from '../features/reading/LaterRow'
import { WorkspaceCard } from '../features/workspaces/WorkspaceCard'
import { Settings } from '../features/settings/Settings'

const welcomeMessages: Record<string, string> = {
  '#enabled': 'Deep Resume is on. Manage site access in Settings.',
  '#declined': 'Site access declined. Deep Resume stays off.',
  '#later': 'You can enable Deep Resume anytime in Settings.',
}

export function Dashboard() {
  const library = useLibrary()
  const [welcome] = useState(() => welcomeMessages[location.hash])
  const action = useAction(welcome)
  useEffect(() => {
    if (welcome) history.replaceState(null, '', location.pathname)
  }, [welcome])
  const [section, setSection] = useState<Section>('All workspaces')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [destination, setDestination] = useState('new')
  const { filtered, reading } = filterLibrary(
    section,
    query,
    library.workspaces,
    library.tabs,
    library.later,
  )
  let content: ReactNode
  if (section === 'Recent drafts')
    content = (
      <RecentDrafts
        action={action}
        onSaved={() => {
          setSection('Frozen')
          setQuery('')
        }}
      />
    )
  else if (section === 'Settings')
    content = <Settings domains={library.domains} rewindEnabled={library.rewindEnabled} action={action} />
  else if (section === 'Read later')
    content = (
      <div className="reading">
        {reading.length ? (
          reading.map((item) => (
            <LaterRow key={item.id} item={item} workspaces={library.workspaces} action={action} />
          ))
        ) : (
          <p className="empty">
            {query
              ? 'No reading links match your search.'
              : 'Save a link from the toolbar to see it here.'}
          </p>
        )}
      </div>
    )
  else
    content = (
      <div className="cards">
        {filtered.length ? (
          filtered.map((workspace) => (
            <WorkspaceCard
              key={workspace.id}
              workspace={workspace}
              library={library}
              action={action}
              destination={destination}
              query={query}
            />
          ))
        ) : (
          <p className="empty">
            {query
              ? 'No workspaces match your search.'
              : section === 'All workspaces'
                ? 'Freeze your first workspace to save your tabs and next action.'
                : 'No ' + section.toLowerCase() + ' workspaces.'}
          </p>
        )}
      </div>
    )
  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Library">
          {sections.map((item) => (
            <button
              key={item}
              aria-current={section === item ? 'page' : undefined}
              onClick={() => {
                setSection(item)
                setQuery('')
              }}
            >
              {item}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <a
            className="coffee-link"
            href={BUY_ME_A_COFFEE_URL}
            target="_blank"
            rel="noreferrer"
          >
            ☕ Buy me a coffee
          </a>
          <span className="local">● Stored on this device</span>
        </div>
      </aside>
      <main className="library">
        <header className="library-header">
          <div>
            <span className="eyebrow">YOUR LIBRARY</span>
            <h1>{section}</h1>
          </div>
          <button
            className="primary"
            onClick={() => setCreating(!creating)}
            aria-expanded={creating}
          >
            {creating ? 'Cancel freeze' : '+ Freeze workspace'}
          </button>
        </header>
        {!welcome && !creating && section === 'All workspaces' && library.suggestDeepResume &&
          <ResumeHint action={action} />}
        {creating && (
          <section className="card create">
            <FreezeForm
              action={action}
              onSaved={() => {
                setCreating(false)
                setSection('Frozen')
                setQuery('')
              }}
            />
          </section>
        )}
        {section !== 'Settings' && section !== 'Recent drafts' && (
          <div className="toolbar">
            <input
              type="search"
              aria-label="Search library"
              placeholder={
                section === 'Read later'
                  ? 'Search reading links…'
                  : 'Search workspaces, tabs, notes and highlights…'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {section !== 'Read later' && <Destination value={destination} set={setDestination} />}
          </div>
        )}
        {library.error && <p role="alert">{library.error}</p>}
        {action.feedback}
        {content}
      </main>
    </div>
  )
}
