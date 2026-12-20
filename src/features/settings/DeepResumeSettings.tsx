import { useEffect, useState } from 'react'
import { defaults } from '../../domain/progress'
import type { ResumeOptions } from '../../domain/types'
import { SitePicker } from './SitePicker'
import { useSiteAccess } from '../../shared/useSiteAccess'
import { command } from '../../messaging/client'
import { clearProgress, deepSettings, dismissResumeHint, removeSiteAccess, saveOptions } from '../../services/deepSettings'
import type { useAction } from '../../shared/useAction'

const controls = [
  ['reading', 'Remember reading positions'],
  ['video', 'Remember YouTube timestamps'],
  ['speed', 'Remember playback speed'],
  ['autoplay', 'Play resumed videos automatically'],
] as const

export function DeepResumeSettings({ action, domains }: { action: ReturnType<typeof useAction>, domains: string[] }) {
  const { origins = [], all, refresh } = useSiteAccess()
  const [options, setOptions] = useState<ResumeOptions>(defaults)
  useEffect(() => {
    void deepSettings().then((settings) => setOptions(settings.options))
  }, [])
  function remove(origin?: string) {
    void action.act(async () => {
      await removeSiteAccess(origin ? [origin] : undefined)
      await dismissResumeHint()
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
        locally when you freeze, resume or save a reading link. The same access lets you
        highlight selected text and see your notes on the page.</p>
      {!all && <SitePicker action={action} origins={origins} excluded={domains} refresh={refresh} showAll />}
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
