import type { Workspace, SavedTab, Later } from '../../domain/types'
import { sessionRecap } from '../../domain/recap'
import { timestamp } from '../../shared/ProgressMeter'

type Props = { workspace: Workspace; tabs: SavedTab[]; later: Later[]; domains: string[]; returnAt?: number }

export function SessionRecap({ workspace, tabs, later, domains, returnAt }: Props) {
  const recap = sessionRecap(workspace, tabs, later, domains)
  const at = returnAt || recap.at
  const days = Math.floor((Date.now() - at) / 86_400_000)
  const hasPosition = recap.checkpoints.some((page) => page.url === recap.focusUrl)
  const body = (
    <div className="recap-body">
      <small>Last activity · {days >= 1 ? (days === 1 ? '1 day' : days + ' days') + ' ago · ' : ''}
        {new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small>
      {recap.topic && <p><b>Likely focus</b> · {recap.topic}</p>}
      {recap.focus && !hasPosition && <p><b>{recap.focused ? 'Last open' : 'Saved page'}</b> · {recap.focus}</p>}
      {recap.checkpoints.map(({ url, title, progress }) => {
        const { video, scroll } = progress!
        return (
          <div className="recap-position" key={url}>
            <span title={title}>{recap.focused && url === recap.focusUrl && <b>Last open · </b>}{title}</span>
            <strong>{video ? timestamp(video.seconds) + ' / ' + timestamp(video.duration)
              : Math.min(100, Math.round(100 * scroll!.y / scroll!.maxY)) + '% down'}</strong>
          </div>
        )
      })}
      {recap.latest && (
        <div className="recap-passage">
          <small>Latest highlight · {recap.latest.title}</small>
          <blockquote title={recap.latest.quote}>{recap.latest.quote}</blockquote>
          {recap.latest.note && <p title={recap.latest.note}>{recap.latest.note}</p>}
        </div>
      )}
      {recap.unread > 0 && <p>{recap.unread} unread in Read later</p>}
      {recap.suggestion && <p className="recap-suggestion"><b>Suggested next step</b> · {recap.suggestion}</p>}
    </div>
  )
  return returnAt
    ? <section className="recap"><strong>Session recap</strong>{body}</section>
    : <details className="editor recap"><summary>Session recap</summary>{body}</details>
}
