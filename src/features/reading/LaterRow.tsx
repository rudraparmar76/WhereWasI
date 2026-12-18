import { command, markReadingDone } from '../../messaging/client'
import { ProgressMeter } from '../../shared/ProgressMeter'
import type { Workspace, Later } from '../../domain/types'
import { assignReadingLink, setOpenOnNextResume, setReadStatus } from '../../services/reading'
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
        <a className="later-title" href={item.url} target="_blank" rel="noreferrer"
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            void action.act(() => command({ kind: 'openReading', itemId: item.id }))
          }}>
          {item.title}
        </a>
        <small>
          {item.status === 'read' ? 'Read' : 'Unread'} · {date(item.savedAt)}
        </small>
        <span className="url">{item.url}</span>
        <ProgressMeter progress={item.progress} />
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
          title="Remove this link from Read later"
          disabled={action.busy}
          onClick={() => void action.act(() => markReadingDone(item))}
        >
          Mark done
        </button>
      </div>
    </article>
  )
}
