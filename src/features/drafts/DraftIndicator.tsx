import { useEffect, useState } from 'react'
import { command } from '../../messaging/client'
import type { useAction } from '../../shared/useAction'

export function DraftIndicator({
  windowId,
  action,
}: {
  windowId?: number
  action: ReturnType<typeof useAction>
}) {
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (windowId === undefined) return
    const key = 'draft-window:' + windowId
    let mounted = true
    const refresh = async () => {
      const stored = await chrome.storage.session.get(key)
      if (mounted) setSaving(Boolean(stored[key]))
    }
    void refresh()
    chrome.storage.session.onChanged.addListener(refresh)
    return () => {
      mounted = false
      chrome.storage.session.onChanged.removeListener(refresh)
    }
  }, [windowId])
  if (!saving || windowId === undefined) return null
  return (
    <section className="capture-summary">
      <strong>Draft saving is on</strong>
      <button
        disabled={action.busy}
        onClick={() =>
          void action.act(async () => {
            await command({ kind: 'pauseDraft', windowId })
            return 'Paused for this window. Your saved draft is in Recent drafts.'
          })
        }
      >
        Pause for this window
      </button>
    </section>
  )
}
