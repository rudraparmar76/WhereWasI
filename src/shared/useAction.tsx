import { useEffect, useState } from 'react'
import { errorText } from './format'

export function useAction(initialMessage = '') {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(initialMessage)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!message || error) return
    const timer = window.setTimeout(() => setMessage(''), 4000)
    return () => window.clearTimeout(timer)
  }, [message, error])

  function clear() {
    setMessage('')
    setError(false)
  }

  async function act(operation: () => Promise<string | void>) {
    if (busy) return
    setBusy(true)
    clear()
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
    clear,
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
            onClick={clear}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3.5 3.5l9 9m0-9-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
    ),
  }
}
