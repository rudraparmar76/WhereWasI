import { dismissResumeHint, requestAccess } from '../../services/deepSettings'
import { useSiteAccess } from '../../shared/useSiteAccess'
import type { useAction } from '../../shared/useAction'

export function ResumeHint({ action }: { action: ReturnType<typeof useAction> }) {
  const { origins } = useSiteAccess()
  if (origins?.length !== 0) return null
  return (
    <section className="resume-hint" aria-label="Try Deep Resume">
      <div>
        <strong>Pick up where you left off</strong>
        <p>Remember reading positions and YouTube timestamps on this device.
          Enable access for all sites here, or choose sites in Settings.</p>
      </div>
      <div className="actions">
        <button className="primary" disabled={action.busy} onClick={() => void action.act(async () =>
          await requestAccess() ? 'Deep Resume enabled for all sites.' : 'Site access declined. Deep Resume stays off.'
        )}>Enable Deep Resume</button>
        <button disabled={action.busy} onClick={() => void action.act(dismissResumeHint)}>Dismiss</button>
      </div>
    </section>
  )
}
