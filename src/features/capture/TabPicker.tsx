import { useMemo } from 'react'
import { suggestGroups } from '../../domain/suggest'

export const tabUrl = (tab: chrome.tabs.Tab) => tab.pendingUrl || tab.url!

export function TabPicker({ tabs, selection, onChange }: {
  tabs: chrome.tabs.Tab[]
  selection?: Set<string>
  onChange: (urls?: Set<string>, label?: string) => void
}) {
  const pages = useMemo(() => {
    const unique = new Map<string, string>()
    for (const tab of tabs) unique.set(tabUrl(tab), tab.title || tabUrl(tab))
    return [...unique].map(([url, title]) => ({ url, title }))
  }, [tabs])
  const groups = useMemo(() => suggestGroups(pages), [pages])
  const selected = selection ?? new Set(pages.map((page) => page.url))
  return (
    <div className="tab-picker">
      {groups.length > 0 && (
        <div className="actions" role="group" aria-label="Suggested topics">
          <button type="button" aria-pressed={!selection} onClick={() => onChange()}>All</button>
          {groups.map(({ label, urls }) => (
            <button
              type="button"
              key={label}
              aria-pressed={selection === urls}
              onClick={() => onChange(urls, label)}
            >
              {label} · {urls.size}
            </button>
          ))}
        </div>
      )}
      <details>
        <summary>Smart Freeze · {selected.size} of {pages.length} {pages.length === 1 ? 'page' : 'pages'}</summary>
        <div className="page-options">
          {pages.map(({ url, title }) => (
            <label className="inline" key={url} title={url}>
              <input
                type="checkbox"
                checked={selected.has(url)}
                onChange={(event) => {
                  const next = new Set(selected)
                  if (event.target.checked) next.add(url)
                  else next.delete(url)
                  onChange(next)
                }}
              />
              <span>{title}<small>{new URL(url).hostname}</small></span>
            </label>
          ))}
        </div>
      </details>
    </div>
  )
}
