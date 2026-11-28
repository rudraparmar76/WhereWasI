export interface ContextTabInput {
  title: string
  url: string
}

export interface ContextSuggestion {
  name: string
  description: string
  nextAction: string
  source: 'chrome-ai' | 'local'
}

export function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return ''
  }
}

function summarizeDomains(tabs: ContextTabInput[]): string {
  const counts = new Map<string, number>()
  for (const tab of tabs) {
    const host = extractHost(tab.url)
    if (host) counts.set(host, (counts.get(host) ?? 0) + 1)
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([host]) => host)
  return top.join(', ')
}

/**
 * Derive a local, deterministic task summary from safe tab metadata (titles and hostnames).
 */
export function suggestContextLocally(tabs: ContextTabInput[]): ContextSuggestion {
  if (tabs.length === 0) {
    return { name: '', description: '', nextAction: '', source: 'local' }
  }
  const titles = tabs.map((tab) => tab.title.trim()).filter(Boolean)
  const primary = titles[0] || extractHost(tabs[0].url) || 'Saved workspace'
  const domains = summarizeDomains(tabs)
  const countLabel = `${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'}`
  const description = domains ? `${countLabel} across ${domains}` : countLabel
  return {
    name: primary.slice(0, 160),
    description,
    nextAction: `Continue with ${primary}`.slice(0, 160),
    source: 'local',
  }
}

