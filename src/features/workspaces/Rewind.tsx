import type { Workspace } from '../../domain/types'
import { command } from '../../messaging/client'
import { ProgressMeter } from '../../shared/ProgressMeter'
import { clearRewind } from '../../services/workspaces'
import type { useAction } from '../../shared/useAction'

export function Rewind({ workspace, action, query = '' }: {
  workspace: Workspace
  action: ReturnType<typeof useAction>
  query?: string
}) {
  const pages = workspace.rewind
  if (!pages?.length) return null
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = pages.filter((page) =>
    terms.some((term) => (page.title + ' ' + page.url).toLowerCase().includes(term)),
  )
  const active = workspace.status === 'active'
  return (
    <details className="editor rewind" open={matches.length > 0}>
      <summary>Rewind · {pages.length}</summary>
      <small>{active ? 'Restore a page to the workspace window.' : 'Restore a page for your next resume.'}</small>
      <ul className="tab-list">
        {(matches.length ? matches : pages).map((page) => (
          <li key={page.url}>
            <div title={page.url}>
              <strong>{page.title}</strong>
              <ProgressMeter progress={page.progress} />
              <small>{new URL(page.url).hostname} · {new Date(page.removedAt).toLocaleString(
                undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
              )}</small>
            </div>
            <button
              disabled={action.busy}
              aria-label={'Restore ' + page.title}
              onClick={() => void action.act(() => command({
                kind: 'restoreRewind', workspaceId: workspace.id, url: page.url,
              }))}
            >
              Restore
            </button>
          </li>
        ))}
      </ul>
      <button
        className="danger"
        disabled={action.busy}
        onClick={() => {
          if (window.confirm('Clear all recently closed pages for this workspace?'))
            void action.act(() => clearRewind(workspace.id))
        }}
      >
        Clear Rewind
      </button>
    </details>
  )
}
