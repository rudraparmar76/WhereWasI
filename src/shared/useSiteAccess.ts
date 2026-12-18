import { useCallback, useEffect, useRef, useState } from 'react'
import { webOrigins } from '../domain/progress'
import { siteAccess } from '../services/deepSettings'

export function useSiteAccess() {
  // Unknown during startup. Avoid briefly prompting people who already opted in.
  const [origins, setOrigins] = useState<string[]>()
  const revision = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++revision.current
    const granted = await siteAccess()
    if (current === revision.current) setOrigins(granted)
  }, [])
  useEffect(() => {
    chrome.permissions.onAdded.addListener(refresh)
    chrome.permissions.onRemoved.addListener(refresh)
    void refresh()
    return () => {
      revision.current++
      chrome.permissions.onAdded.removeListener(refresh)
      chrome.permissions.onRemoved.removeListener(refresh)
    }
  }, [refresh])
  return { origins, refresh, all: webOrigins.every((origin) => origins?.includes(origin)) }
}
