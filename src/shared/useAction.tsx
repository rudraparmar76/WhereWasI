import { useState } from 'react'
import { errorText } from './format'

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  async function act(operation: () => Promise<string | void>) {
    if (busy) return
    setBusy(true)
    setMessage('')
    setError(false)
    try {
      setMessage((await operation()) || '')
    } catch (error) {
      setError(true)
      setMessage(errorText(error))
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    act,
    feedback: (
      <p className={error ? 'feedback error' : 'feedback'} role={error ? 'alert' : 'status'}>
        {message}
      </p>
    ),
  }
}
