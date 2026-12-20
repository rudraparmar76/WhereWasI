import type { Later, SavedTab, Workspace } from './types'
import { cleanTabTitle, extractHost, sharedTopic } from './suggest'
import { allowedUrl } from './urlPolicy'

export function sessionRecap(workspace: Workspace, tabs: SavedTab[], later: Later[], domains: string[]) {
  const eligible = (page: SavedTab | Later) =>
    page.workspaceId === workspace.id && Boolean(allowedUrl(page.url, domains))
  const working = tabs.filter(eligible)
  const reading = later.filter(eligible)
  const highlights = (workspace.highlights ?? []).filter((item) => allowedUrl(item.url, domains))
  const latest = highlights[0]
  const focused = working.find((tab) => tab.id === workspace.lastFocusedTabId)
  const unread = reading.filter((item) => item.status === 'unread')
  const title = (page: { title: string; url: string }) =>
    (page.title === page.url ? '' : cleanTabTitle(page.title)) || extractHost(page.url)
  // A tab merely being open isn't evidence of having read it. Prioritize actual
  // checkpoints, explicit notes and the last focused page over tab order.
  const signals = new Map<string, number>()
  for (const item of highlights) {
    if (!signals.has(item.url)) signals.set(item.url, item.updatedAt)
  }
  const score = (page: SavedTab | Later) => Math.max(
    signals.get(page.url) ?? 0, page.progress?.savedAt ?? 0,
    page === focused ? workspace.lastActivityAt ?? workspace.createdAt : 0,
  )
  const ranked = [...working, ...reading].sort((a, b) => score(b) - score(a))
  const seen = new Set<string>()
  const distinct = ranked.filter((page) => {
    if (seen.has(page.url)) return false
    seen.add(page.url)
    return true
  })
  const checkpoints = distinct.filter(({ progress }) =>
    progress?.video?.seconds || progress?.scroll?.y).slice(0, 3)
  const focus = focused ?? checkpoints[0] ?? working[0]
  const evidence = distinct.filter((page) => score(page) > 0).slice(0, 4)
  const topic = evidence.length > 1 ? sharedTopic(evidence.map(title)) : undefined
  const at = Math.max(workspace.createdAt, workspace.lastActivityAt ?? workspace.updatedAt,
    latest?.updatedAt ?? 0, ...distinct.map(score), ...reading.map((item) => item.savedAt))
  let suggestion = ''
  if (!workspace.nextAction.trim()) {
    const unfinished = checkpoints.find(({ progress }) => {
      const { video, scroll } = progress!
      return video ? video.seconds < video.duration - 3 : scroll && scroll.y < scroll.maxY * 0.98
    })
    if (latest && latest.updatedAt >= (unfinished?.progress?.savedAt ?? 0))
      suggestion = 'Review your highlight in ' + title(latest)
    else if (unfinished)
      suggestion = (unfinished.progress?.video ? 'Continue watching ' : 'Continue reading ') + title(unfinished)
    else if (unread.length) suggestion = 'Open your unread reference, ' + title(unread[0])
    else if (focus) suggestion = 'Revisit ' + title(focus)
  }
  return {
    at, topic, checkpoints, latest, unread: unread.length, suggestion,
    focus: focus && title(focus), focusUrl: focus?.url, focused: Boolean(focused),
  }
}

export function needsRecap(workspace: Workspace, at: number, now: number) {
  return Boolean(workspace.nextAction.trim() || workspace.highlights?.length || now - at >= 86_400_000)
}
