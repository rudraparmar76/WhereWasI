import type { Workspace, Later } from '../../domain/types'
import {
  assignReadingLink,
  setOpenOnNextResume,
  setReadStatus,
  deleteReadingLink,
} from '../../services/reading'
import { date } from '../../shared/format'
import { useAction } from '../../shared/useAction'
import { Assignment } from './Assignment'

export function LaterRow({
  item,
  workspaces,
  action,
}: {
  item: Later
  workspaces: Workspace[]
  action: ReturnType<typeof useAction>
}) {
  return (
    <article className="later-row">
      <div>
        <a className="later-title" href={item.url} target="_blank" rel="noreferrer">
          {item.title}
        </a>
        <small>
          {item.status === 'read' ? 'Read' : 'Unread'} · {date(item.savedAt)}
        </small>
        <span className="url">{item.url}</span>
      </div>
      <Assignment
        workspaces={workspaces}
        selected={item.workspaceId}
        change={(workspaceId) =>
          void action.act(async () => {
            await assignReadingLink(item.id, workspaceId)
            return 'Assignment updated.'
          })
        }
      />
      {item.workspaceId && (
        <label className="inline">
          <input
            type="checkbox"
            checked={Boolean(item.nextResumeRequest)}
            disabled={action.busy}
            onChange={(event) => {
              const checked = event.target.checked
              void action.act(async () => {
                await setOpenOnNextResume(item.id, checked)
              })
            }}
          />
          Open on next resume
        </label>
      )}
      <div className="actions">
        <button
          disabled={action.busy}
          onClick={() =>
            void action.act(async () => {
              await setReadStatus(item.id, item.status === 'read' ? 'unread' : 'read')
            })
          }
        >
          {item.status === 'read' ? 'Mark unread' : 'Mark read'}
        </button>
        <button
          className="danger"
          disabled={action.busy}
          onClick={() =>
            void action.act(async () => {
              await deleteReadingLink(item.id)
              return 'Link deleted.'
            })
          }
        >
          Delete link
        </button>
      </div>
    </article>
  )
}
