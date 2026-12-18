import { useEffect, useState } from 'react'
import { defaults, originPattern, webOrigins } from '../../domain/progress'
import type { ResumeOptions } from '../../domain/types'
import { allowedUrl } from '../../domain/urlPolicy'
import { command } from '../../messaging/client'
import { clearProgress, deepSettings, removeSiteAccess, saveOptions } from '../../services/deepSettings'
import type { useAction } from '../../shared/useAction'

const controls = [
  ['reading', 'Remember reading positions'],
  ['video', 'Remember YouTube timestamps'],
  ['speed', 'Remember playback speed'],
  ['autoplay', 'Play resumed videos automatically'],
] as const

export function DeepResumeSettings({ action }: { action: ReturnType<typeof useAction> }) {
  const [site, setSite] = useState('')
  const [origins, setOrigins] = useState<string[]>([])
  const [options, setOptions] = useState<ResumeOptions>(defaults)
  const [excluded, setExcluded] = useState<string[]>([])
  async function refresh() {
    const settings = await deepSettings()
    setOrigins(settings.origins)
    setOptions(settings.options)
    setExcluded(settings.excluded)
  }
  useEffect(() => {
    void refresh()
    chrome.permissions.onAdded.addListener(refresh)
    chrome.permissions.onRemoved.addListener(refresh)
    return () => {
      chrome.permissions.onAdded.removeListener(refresh)
      chrome.permissions.onRemoved.removeListener(refresh)
    }
  }, [])
  const all = webOrigins.every((origin) => origins.includes(origin))
  function allow(input?: string) {
    void action.act(async () => {
      let requested = webOrigins
      if (input !== undefined) {
        const url = allowedUrl(input.includes('://') ? input : 'https://' + input, excluded)
        if (!url || url.hostname.includes('*')) throw new Error('Enter an eligible website.')
        requested = [originPattern(url)]
      }
      const granted = await chrome.permissions.request({ origins: requested })
      if (!granted) return 'Site access declined.'
      setSite('')
      await refresh()
      return 'Deep Resume enabled for approved sites.'
    })
  }
  function remove(origin?: string) {
    void action.act(async () => {
      await removeSiteAccess(origin ? [origin] : undefined)
      await refresh()
      return 'Site access removed.'
    })
  }
  return (
    <section className="card stack deep-settings">
      <div className="card-heading">
        <h2>Deep Resume</h2>
        <span className={origins.length ? 'status active' : 'status'}>
          {all ? 'All sites' : origins.length ? 'Approved sites' : 'Off'}
        </span>
      </div>
      <p>Return to your place in articles and YouTube videos. Allow a site to save progress
        locally when you freeze, resume or save a reading link.</p>
      {!all && (
        <form className="stack" onSubmit={(event) => {
          event.preventDefault()
          allow(site.trim())
        }}>
          <label>Website
            <input value={site} onChange={(event) => setSite(event.target.value)}
              placeholder="docs.stripe.com" required />
          </label>
          <div className="actions">
            <button className="primary" disabled={action.busy}>Allow site</button>
            {!origins.includes('https://www.youtube.com/*') && (
              <button type="button" disabled={action.busy} onClick={() => allow('www.youtube.com')}>
                Allow YouTube
              </button>
            )}
            <button type="button" disabled={action.busy} onClick={() => allow()}>Allow all sites</button>
          </div>
        </form>
      )}
      {!!origins.length && <>
        {!all && <ul className="tab-list">
          {origins.map((origin) => (
            <li key={origin}>
              <span>{origin.slice(0, -2)}</span>
              <button disabled={action.busy} onClick={() => remove(origin)}>Revoke</button>
            </li>
          ))}
        </ul>}
        {controls.map(([key, label]) => (
          <label key={key} className="inline">
            <input type="checkbox" checked={options[key]}
              disabled={action.busy || (!options.video && (key === 'speed' || key === 'autoplay'))}
              onChange={(event) => {
                const next = { ...options, [key]: event.target.checked }
                void action.act(async () => {
                  await saveOptions(next)
                  setOptions(next)
                  await command({ kind: 'refreshProgress' })
                })
              }} />
            {label}
          </label>
        ))}
        <button disabled={action.busy} onClick={() => remove()}>Turn off Deep Resume</button>
      </>}
      <small>Revoking access stops capture and restoration. Saved positions stay on this device
        until you clear them. Excluded websites are always skipped.</small>
      <button className="danger" disabled={action.busy} onClick={() => {
        if (window.confirm('Clear reading positions and timestamps from all workspaces, Rewind and Read later?'))
          void action.act(clearProgress)
      }}>Clear saved progress</button>
    </section>
  )
}
