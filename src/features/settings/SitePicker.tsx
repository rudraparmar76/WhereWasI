import { useState } from 'react'
import { originPattern } from '../../domain/progress'
import { allowedUrl } from '../../domain/urlPolicy'
import { requestAccess } from '../../services/deepSettings'
import type { useAction } from '../../shared/useAction'

export function SitePicker({ action, origins, excluded, refresh, showAll = false }: {
  action: ReturnType<typeof useAction>
  origins: string[]
  excluded: string[]
  refresh: () => Promise<void>
  showAll?: boolean
}) {
  const [site, setSite] = useState('')
  function allow(input?: string) {
    void action.act(async () => {
      let requested: string[] | undefined
      if (input !== undefined) {
        const url = allowedUrl(input.includes('://') ? input : 'https://' + input, excluded)
        // Chromium can encode a wildcard as %2A in the host. Only request a literal host.
        if (!url || /[*%]/.test(url.hostname)) throw new Error('Enter an eligible website.')
        requested = [originPattern(url)]
      }
      if (!await requestAccess(requested)) return 'Site access declined.'
      await refresh()
      setSite('')
      return 'Deep Resume enabled for approved sites.'
    })
  }
  return (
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
        {showAll && <button type="button" disabled={action.busy} onClick={() => allow()}>
          Allow all sites
        </button>}
      </div>
    </form>
  )
}
