import { useEffect, useState } from 'react'
import { SitePicker } from '../features/settings/SitePicker'
import { requestAccess } from '../services/deepSettings'
import { preferences } from '../services/settings'
import { Brand } from '../shared/Brand'
import { useAction } from '../shared/useAction'
import { useSiteAccess } from '../shared/useSiteAccess'

function Example() {
  return (
    <div className="welcome-example" aria-label="Example workspace" role="group">
      <span className="eyebrow">EXAMPLE WORKSPACE</span>
      <h2>Learning photography</h2>
      <div className="example-page">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
        </svg>
        <div>Understanding exposure<small>Article · 68% read</small></div>
        <div className="example-track"><span style={{ width: '68%' }} /></div>
      </div>
      <div className="example-page">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="4" />
          <path d="M10 9v6l5-3z" />
        </svg>
        <div>Portrait lighting<small>YouTube · 12:10 of 28:00 · 1.5×</small></div>
        <div className="example-track"><span style={{ width: '43.45%' }} /></div>
      </div>
    </div>
  )
}

function finish(result: 'enabled' | 'declined' | 'later') {
  window.location.replace('dashboard.html#' + result)
}

export function Welcome() {
  const action = useAction()
  const { origins, all, refresh } = useSiteAccess()
  const [selecting, setSelecting] = useState(false)
  const [excluded, setExcluded] = useState<string[] | null>()
  useEffect(() => {
    void preferences().then(setExcluded, () => setExcluded(null))
  }, [])
  const ready = Boolean(origins && excluded)
  const enabled = Boolean(origins?.length)
  return (
    <main className="welcome">
      <Brand />
      <div className="welcome-layout">
        <section className="welcome-setup">
          <span className="eyebrow">DEEP RESUME</span>
          <h1>{selecting ? 'Choose websites' : 'Pick up where you left off.'}</h1>
          {selecting ? (
            <>
              <p>Add one website at a time. WhereWasI will only remember your place on sites you approve.</p>
              {origins && excluded && !all && (
                <SitePicker action={action} origins={origins} excluded={excluded} refresh={refresh} />
              )}
              {enabled && <p className="approved" role="status">Approved: {all ? 'All sites' :
                origins?.map((origin) => origin.slice(0, -2)).join(', ')}</p>}
              <div className="actions">
                <button className={enabled ? 'primary' : 'skip'} disabled={action.busy}
                  onClick={() => finish(enabled ? 'enabled' : 'later')}>
                  {enabled ? 'Continue to dashboard' : 'Maybe later'}
                </button>
                <button disabled={action.busy} onClick={() => {
                  action.clear()
                  setSelecting(false)
                }}>Back</button>
              </div>
            </>
          ) : (
            <>
              <p>Resume a workspace at the paragraph you were reading or the moment you paused
                on YouTube, with your playback speed restored.</p>
              <p className="welcome-detail">WhereWasI needs site access to remember progress and show your saved highlights.
                It stays on this device. You can change access anytime in Settings.</p>
              <div className="welcome-choices">
                {!all && <button className="primary" disabled={!ready || action.busy}
                  onClick={() => void action.act(async () => {
                    const granted = await requestAccess()
                    finish(granted || enabled ? 'enabled' : 'declined')
                  })}>Enable Deep Resume on all sites</button>}
                {!all && <button disabled={!ready || action.busy}
                  onClick={() => setSelecting(true)}>Choose specific websites</button>}
                <button className={enabled ? 'primary' : 'skip'} disabled={action.busy}
                  onClick={() => finish(enabled ? 'enabled' : 'later')}>
                  {enabled ? 'Continue to dashboard' : 'Maybe later'}
                </button>
              </div>
            </>
          )}
          {excluded === null && (
            <div className="stack">
              <p role="alert">WhereWasI couldn’t open local storage. Check that this browser profile
                can save data, then try again.</p>
              <button onClick={() => location.reload()}>Retry setup</button>
            </div>
          )}
        </section>
        <Example />
      </div>
      {action.feedback}
    </main>
  )
}
