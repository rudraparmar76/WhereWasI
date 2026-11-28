import { useState } from 'react'
import { command } from '../../messaging/client'
import { draftsEnabled } from '../../services/drafts'
import type { useAction } from '../../shared/useAction'
import { useDraftQuery } from './useDraftQuery'

export function DraftSettings({ action }: { action: ReturnType<typeof useAction> }) {
  const { value: enabled, error } = useDraftQuery(draftsEnabled)
  const [confirm, setConfirm] = useState(false)
  return (
    <section className="card stack">
      <h2>Window drafts</h2>
      <label className="inline">
        <input
          type="checkbox"
          checked={enabled ?? false}
          disabled={enabled === undefined || action.busy}
          onChange={(event) => {
            const checked = event.target.checked
            void action.act(async () => {
              await command({ kind: 'setDraftCapture', enabled: checked })
              return checked
                ? 'Drafts enabled for new windows.'
                : 'Draft capture stopped. Existing drafts are kept.'
            })
          }}
        />{' '}
        Keep drafts of new windows
      </label>
      <p>
        Save page titles and URLs from new regular windows on this device. Drafts expire seven days
        after their last change or resume. Private windows and excluded sites are skipped.
      </p>
      {error && <p role="alert">{error}</p>}
      {confirm ? (
        <div className="confirm">
          <p>Erase all recent drafts and stop draft capture in their open windows?</p>
          <button
            className="danger"
            disabled={action.busy}
            onClick={() =>
              void action.act(async () => {
                await command({ kind: 'eraseDrafts' })
                setConfirm(false)
                return 'Drafts erased.'
              })
            }
          >
            Confirm erase drafts
          </button>{' '}
          <button onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)}>Erase existing drafts</button>
      )}
    </section>
  )
}
