export function allowedUrl(value: string, excluded: string[]): URL | undefined {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return
    const parameters = [
      ...url.searchParams.keys(),
      ...new URLSearchParams(url.hash.slice(1)).keys(),
    ]
    if (
      parameters.some((key) =>
        /(^|[_-])(token|password|passwd|secret|authorization|signature|credential|api[_-]?key|code)($|[_-])/i.test(
          key,
        ),
      )
    )
      return
    if (excluded.some((domain) => url.hostname === domain || url.hostname.endsWith('.' + domain)))
      return
    return url
  } catch {
    return
  }
}

export function tabAllowed(tab: chrome.tabs.Tab, excluded: string[]) {
  return !tab.incognito && allowedUrl(tab.pendingUrl ?? tab.url ?? '', excluded)
}
