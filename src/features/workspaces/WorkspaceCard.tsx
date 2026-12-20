import { pauseAutosave } from '../../messaging/client'
import { TrackingControls } from '../capture/TrackingControls'
import { useState } from 'react'
import type { Workspace } from '../../domain/types'
import { deleteWorkspace, setArchived } from '../../services/workspaces'
import { date } from '../../shared/format'
import { useLibrary } from '../../shared/useLibrary'
import { useAction } from '../../shared/useAction'
import { reopen } from '../resume/reopen'
import { Context } from './Context'
import { WorkspaceEditor } from './WorkspaceEditor'
import { Rewind } from './Rewind'
import { ProgressMeter } from '../../shared/ProgressMeter'
import { LaterRow } from '../reading/LaterRow'
import { Highlights } from './Highlights'
import { SessionRecap } from './SessionRecap'

export function WorkspaceCard({
  workspace,
  library,
  action,
  destination,
  query,
}: {
  workspace: Workspace
  library: ReturnType<typeof useLibrary>
  action: ReturnType<typeof useAction>
  destination: string
  query: string
}) {
  const [editing, setEditing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const tabs = library.tabs
    .filter((tab) => tab.workspaceId === workspace.id)
    .sort((a, b) => a.position - b.position)
  const later = library.later.filter((item) => item.workspaceId === workspace.id)
  const lastTab = tabs.find((tab) => tab.id === workspace.lastFocusedTabId)
  return (
    <article className={expanded ? 'card expanded' : 'card'}>
      <div className="card-heading">
        <span className={'status ' + workspace.status}>{workspace.status}</span>
        <div className="card-heading-meta">
          <small>Saved {date(workspace.updatedAt)}</small>
          <button
            type="button"
            className="card-toggle"
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse' : 'Expand'}
            title={expanded ? 'Collapse' : 'Expand'}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {expanded ? <path d="M4 10l4-4 4 4" /> : <path d="M4 6l4 4 4-4" />}
            </svg>
          </button>
        </div>
      </div>
      <h2 title={workspace.name}>{workspace.name}</h2>
      <Context workspace={workspace} />
      {lastTab && tabs.length > 1 && workspace.status === 'frozen' && (
        <div className="last-tab" title={lastTab.title}>Last viewed · {lastTab.title}</div>
      )}
      <div className="card-footer">
        <div className="metadata">
          {tabs.length} {tabs.length === 1 ? 'tab' : 'tabs'}
          {workspace.lastResumedAt && ' · Resumed ' + date(workspace.lastResumedAt)}
        </div>
        <TrackingControls workspace={workspace} action={action} />
        <div className="actions">
          <button
            className="primary"
            disabled={action.busy}
            onClick={() => void action.act(() => reopen(workspace.id, destination))}
          >
            {workspace.status === 'active' ? 'Go to window' : 'Resume'}
          </button>
          <button onClick={() => setEditing(!editing)} aria-expanded={editing}>
            {editing ? 'Done editing' : 'Edit'}
          </button>
          <button
            disabled={action.busy}
            onClick={() =>
              void action.act(async () => {
                if (workspace.status === 'active') await pauseAutosave(workspace.id)
                await setArchived(workspace.id, workspace.status !== 'archived')
                return workspace.status === 'archived'
                  ? 'Workspace moved to Frozen.'
                  : 'Workspace archived.'
              })
            }
          >
            {workspace.status === 'archived'
              ? 'Unarchive'
              : workspace.status === 'active'
                ? 'Finish workspace'
                : 'Archive'}
          </button>
          <button className="danger" onClick={() => setConfirmDelete(!confirmDelete)}>
            Delete
          </button>
        </div>
        {confirmDelete && (
          <div className="confirm">
            <p>Delete this workspace, its saved tabs and highlights? Reading links will become unassigned.</p>
            <button
              className="danger"
              disabled={action.busy}
              onClick={() =>
                void action.act(async () => {
                  await deleteWorkspace(workspace.id)
                  return 'Workspace deleted.'
                })
              }
            >
              Confirm delete
            </button>{' '}
            <button onClick={() => setConfirmDelete(false)}>Cancel</button>
          </div>
        )}
        <SessionRecap workspace={workspace} tabs={tabs} later={later} domains={library.domains} />
        <Highlights workspace={workspace} action={action} />
        {editing ? (
          <WorkspaceEditor workspace={workspace} tabs={tabs} action={action} />
        ) : (
          tabs.length > 0 && (
            <details className="editor">
              <summary>View tabs</summary>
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
            </details>
          )
        )}
        {library.rewindEnabled && <Rewind workspace={workspace} action={action} query={query} />}
        {later.length > 0 && (
          <details className="editor">
            <summary>Read later · {later.length}</summary>
            {later.map((item) => (
              <LaterRow key={item.id} item={item} workspaces={library.workspaces} action={action} />
            ))}
          </details>
        )}
      </div>
    </article>
  )
}
