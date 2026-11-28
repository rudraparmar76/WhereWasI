import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { errorText } from '../../shared/format'

export function useDraftQuery<T>(read: () => Promise<T>) {
  const [value, setValue] = useState<T>()
  const [error, setError] = useState('')
  useEffect(() => {
    const subscription = liveQuery(read).subscribe({
      next: setValue,
      error: (err) => setError(errorText(err)),
    })
    return () => subscription.unsubscribe()
  }, [read])
  return { value, error }
}
