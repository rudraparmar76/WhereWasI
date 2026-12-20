export interface ContextTabInput {
  title: string
  url: string
}

export interface ContextSuggestion {
  name: string
  description: string
  nextAction: string
  source: 'local'
}

const STOP_WORDS = new Set([
  'a', 'about', 'all', 'an', 'and', 'are', 'as', 'at', 'be', 'best', 'by', 'can', 'com',
  'do', 'docs', 'documentation', 'does', 'for', 'from', 'get', 'guide', 'how', 'in', 'into',
  'is', 'it', 'its', 'make', 'more', 'my', 'new', 'not', 'of', 'on', 'or', 'our', 'overview',
  'page', 'search', 'set', 'that', 'the', 'their', 'this', 'to', 'up', 'use', 'using', 'vs',
  'was', 'what', 'when', 'where', 'which', 'who', 'why', 'will', 'with', 'you', 'your',
])

const TRAILING_NOISE = /\s+(?:-|–|—|\||·)\s+(?:google search|bing|duckduckgo|github|stack overflow|youtube|medium|reddit|documentation|docs)$/i

export function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return ''
  }
}

export function cleanTabTitle(title: string): string {
  return title.trim().replace(TRAILING_NOISE, '').replace(/\s+/g, ' ').trim()
}

// Prefer a phrase that actually recurs in the titles. Unrelated pages don't
// justify a guessed topic, even when they share a host.
export function sharedTopic(titles: string[]) {
  const phrases = new Map<string, { text: string; count: number; size: number }>()
  for (const title of titles) {
    const words = cleanTabTitle(title).match(/[\p{L}\p{N}]+/gu)?.slice(0, 20) ?? []
    const seen = new Set<string>()
    for (let i = 0; i < words.length; i++) {
      for (let size = 1; size <= 3 && i + size <= words.length; size++) {
        const slice = words.slice(i, i + size)
        if (slice.some((word) => STOP_WORDS.has(word.toLowerCase()) ||
          word.length < 3 || word.length > 36 || !/\p{L}/u.test(word))) break
        const text = slice.join(' ')
        const key = text.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        const phrase = phrases.get(key) ?? { text, count: 0, size }
        phrase.count++
        phrases.set(key, phrase)
      }
    }
  }
  return [...phrases.values()].filter((item) => item.count > 1)
    .sort((a, b) => b.count - a.count || b.size - a.size)[0]?.text
}

// Each suggestion is a selectable set, so one page can belong to several topics.
export function suggestGroups(tabs: ContextTabInput[]) {
  const candidates = new Map<string, { label: string; urls: Set<string> }>()
  function add(label: string, url: string) {
    const key = label.toLowerCase()
    const group = candidates.get(key) ?? { label, urls: new Set<string>() }
    group.urls.add(url)
    candidates.set(key, group)
  }
  const total = new Set(tabs.map((tab) => tab.url)).size
  for (const { url, title } of tabs) {
    const host = extractHost(url)
    if (!host) continue
    if (host === 'github.com' || host === 'gitlab.com') {
      const [, owner, repo] = new URL(url).pathname.split('/')
      if (owner && repo) add(owner + '/' + repo, url)
    }
    if (title && title !== url) {
      const words = cleanTabTitle(title).match(/[\p{L}\p{N}]+/gu) ?? []
      for (const word of words) {
        if (word.length >= 3 && word.length <= 36 && !STOP_WORDS.has(word.toLowerCase()) && /\p{L}/u.test(word))
          add(word, url)
      }
    }
    add(host, url)
  }
  const groups: { label: string; urls: Set<string> }[] = []
  for (const group of [...candidates.values()].sort((a, b) => b.urls.size - a.urls.size)) {
    if (group.urls.size < 2 || group.urls.size === total) continue
    if (groups.some((other) => group.urls.size === other.urls.size &&
      [...group.urls].every((url) => other.urls.has(url)))) continue
    groups.push(group)
    if (groups.length === 5) break
  }
  return groups
}

function topHosts(tabs: ContextTabInput[]): string[] {
  const counts = new Map<string, number>()
  for (const tab of tabs) {
    const host = extractHost(tab.url)
    if (host) counts.set(host, (counts.get(host) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([host]) => host)
}

function extractTopKeywords(titles: string[]): string[] {
  const counts = new Map<string, { count: number; display: string }>()
  for (const title of titles) {
    const seenInTitle = new Set<string>()
    for (const raw of title.split(/[^a-zA-Z0-9]+/)) {
      if (raw.length < 3) continue
      const lower = raw.toLowerCase()
      if (STOP_WORDS.has(lower) || /^\d+$/.test(lower) || seenInTitle.has(lower)) continue
      seenInTitle.add(lower)
      const entry = counts.get(lower)
      if (entry) entry.count += 1
      else counts.set(lower, { count: 1, display: raw })
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((item) => item.display)
}

function detectIntent(tabs: ContextTabInput[], titles: string[]): string {
  const joined = titles.join(' ').toLowerCase()
  const hosts = tabs.map((t) => extractHost(t.url).toLowerCase())
  if (/\b(pricing|fees|compare|comparison|alternative|plans)\b/.test(joined)) return 'Comparing'
  if (
    hosts.some((h) => h === 'github.com' || h === 'stackoverflow.com' || h === 'localhost' || h === '127.0.0.1') ||
    /\b(bug|error|fix|issue|debug|pull request|pr)\b/.test(joined)
  ) {
    return 'Working on'
  }
  if (hosts.some((h) => h.includes('youtube.com') || h === 'youtu.be')) return 'Watching'
  return 'Researching'
}

function formatTopicLabel(keywords: string[]): string {
  return keywords
    .map((word) => (word === word.toLowerCase() ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' · ')
}

/**
 * Derive a local, zero-download task summary from safe tab metadata (titles and hostnames).
 */
export function suggestContextLocally(tabs: ContextTabInput[]): ContextSuggestion {
  if (tabs.length === 0) {
    return { name: '', description: '', nextAction: '', source: 'local' }
  }
  const cleanedTitles = tabs.map((tab) => cleanTabTitle(tab.title)).filter(Boolean)
  const primary = cleanedTitles[0] || extractHost(tabs[0].url) || 'Saved workspace'
  const hosts = topHosts(tabs)
  const keywords = extractTopKeywords(cleanedTitles)
  const intent = detectIntent(tabs, cleanedTitles)

  const name =
    tabs.length > 1 && keywords.length >= 2
      ? `${formatTopicLabel(keywords)} (${intent})`.slice(0, 160)
      : primary.slice(0, 160)

  const countLabel = `${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'}`
  const description = hosts.length
    ? `${intent} ${countLabel} across ${hosts.join(', ')}`
    : `${intent} ${countLabel}`

  const nextAction =
    intent === 'Comparing' && keywords.length >= 2
      ? `Compare ${formatTopicLabel(keywords.slice(0, 2))}`.slice(0, 160)
      : `Continue with ${primary}`.slice(0, 160)

  return { name, description, nextAction, source: 'local' }
}
