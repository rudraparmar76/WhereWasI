import { useEffect, useState } from 'react'
import { errorText } from './format'

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!message || error) return
    const timer = window.setTimeout(() => setMessage(''), 4000)
    return () => window.clearTimeout(timer)
  }, [message, error])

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
      <div className={error ? 'toast error' : 'toast'} hidden={!message}>
        <p className={error ? 'feedback error' : 'feedback'} role={error ? 'alert' : 'status'}>
          {message}
        </p>
        {message && (
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss notification"
            onClick={() => {
              setMessage('')
              setError(false)
            }}
          >
            ×
          </button>
        )}
      </div>
    ),
  }
}
