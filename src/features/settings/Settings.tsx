import { ShortcutSetting } from './ShortcutSetting'
import { DeepResumeSettings } from './DeepResumeSettings'
import { DraftSettings } from '../drafts/DraftSettings'
import { command } from '../../messaging/client'
import { useState } from 'react'
import { addExclusion, removeExclusion, setRewindEnabled } from '../../services/settings'
import { exportData } from '../../services/data'
import { useAction } from '../../shared/useAction'

export function Settings({
  domains,
  rewindEnabled,
  action,
}: {
  domains: string[]
  rewindEnabled: boolean
  action: ReturnType<typeof useAction>
}) {
  const [domain, setDomain] = useState('')
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="settings">
      <DeepResumeSettings action={action} domains={domains} />
      <DraftSettings action={action} />
      <section className="card stack">
        <h2>Workspace Rewind</h2>
        <label className="inline">
          <input
            type="checkbox"
            checked={rewindEnabled}
            disabled={action.busy}
            onChange={(event) => {
              const enabled = event.target.checked
              if (enabled || window.confirm('Turn off Rewind and clear it for all workspaces?'))
                void action.act(() => setRewindEnabled(enabled))
            }}
          />
          Remember recently closed pages
        </label>
        <p>Auto-save keeps up to 20 closed or replaced pages per workspace on this device.
          Turning this off clears all Rewind lists.</p>
      </section>
      <ShortcutSetting action={action} />
      <section className="card stack">
        <h2>Excluded websites</h2>
        <p>Exclude a domain and its subdomains from capture and restore. This also deletes their highlights, notes, Rewind entries and saved positions.</p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void action.act(async () => {
              await addExclusion(domain)
              await command({ kind: 'refreshProgress' })
              setDomain('')
              return 'Exclusion saved.'
            })
          }}
        >
          <label>
            Domain
            <input
              required
              placeholder="example.com"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
            />
          </label>
          <button disabled={action.busy}>Add exclusion</button>
        </form>
        <ul className="tab-list">
          {domains.map((value) => (
            <li key={value}>
              <span>{value}</span>
              <button
                disabled={action.busy}
                onClick={() =>
                  void action.act(async () => {
                    await removeExclusion(value)
                  })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="card stack">
        <h2>Your data</h2>
        <p>Saved workspaces and reading links are stored in this Chrome profile.</p>
        <div className="actions">
          <button
            disabled={action.busy}
            onClick={() =>
              void action.act(async () => {
                const url = URL.createObjectURL(
                  new Blob([JSON.stringify(await exportData(), null, 2)], {
                    type: 'application/json',
                  }),
                )
                const link = document.createElement('a')
                link.href = url
                link.download = 'wherewasi-export.json'
                link.click()
                window.setTimeout(() => URL.revokeObjectURL(url), 1000)
              })
            }
          >
            Export JSON
          </button>
          <button className="danger" onClick={() => setConfirm(true)}>
            Delete all data
          </button>
        </div>
        {confirm && (
          <div className="confirm">
            <p>Permanently delete all workspaces, highlights, notes, drafts, reading links and exclusions?</p>
            <button
              className="danger"
              disabled={action.busy}
              onClick={() =>
                void action.act(async () => {
                  await command({ kind: 'clearAll' })
                  setConfirm(false)
                  return 'All saved data deleted.'
                })
              }
            >
              Confirm delete all
            </button>{' '}
            <button onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        )}
      </section>
    </div>
  )
}
