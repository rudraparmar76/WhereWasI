import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import type { Workspace, SavedTab, Later } from '../domain/types'
import { readLibrary } from '../services/library'
import { errorText } from './format'

export function useLibrary() {
  const [library, setLibrary] = useState({
    workspaces: [] as Workspace[],
    tabs: [] as SavedTab[],
    later: [] as Later[],
    domains: [] as string[],
    rewindEnabled: true,
    suggestDeepResume: false,
  })
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const subscription = liveQuery(readLibrary).subscribe({
      next: (data) => { setLibrary(data); setLoaded(true) },
      error: (error) => setError(errorText(error)),
    })
    return () => subscription.unsubscribe()
  }, [])
  return { ...library, error, loaded }
}
