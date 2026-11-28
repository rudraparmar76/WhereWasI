import { useEffect, useState } from 'react'
import type { useAction } from '../../shared/useAction'

export function ShortcutSetting({ action }: { action: ReturnType<typeof useAction> }) {
  const [shortcut, setShortcut] = useState<string>()
  useEffect(() => {
    void chrome.commands
      .getAll()
      .then((commands) =>
        setShortcut(commands.find((c) => c.name === '_execute_action')?.shortcut || ''),
      )
  }, [])
  return (
    <section className="card stack">
      <h2>Toolbar shortcut</h2>
      {shortcut !== undefined && <p>{shortcut || 'No shortcut assigned.'}</p>}
      <button
        onClick={() =>
          void action.act(async () => {
            await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })
          })
        }
      >
        {shortcut ? 'Change shortcut' : 'Set shortcut'}
      </button>
    </section>
  )
}
