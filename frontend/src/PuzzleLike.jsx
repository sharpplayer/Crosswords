import { useEffect, useState } from 'react'

export function usePuzzleLike({ puzzleId, account, onSignIn }) {
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const url = `/api/puzzles/${puzzleId}/like`

  useEffect(() => {
    const controller = new AbortController()
    setState(null)
    setError('')
    if (account && puzzleId) {
      fetch(url, { signal: controller.signal, cache: 'no-store' })
        .then((response) => {
          if (!response.ok) throw new Error('Could not load your like. Refresh to try again.')
          return response.json()
        })
        .then(setState)
        .catch((error) => { if (error.name !== 'AbortError') setError(error.message) })
    }
    return () => controller.abort()
  }, [url, account, puzzleId])

  async function toggle(beforeSignIn) {
    if (!account) {
      beforeSignIn?.()
      onSignIn()
      return
    }
    if (!state || busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(url, {
        method: state.liked ? 'DELETE' : 'PUT',
        headers: { [state.csrfHeader]: state.csrfToken },
      })
      if (!response.ok) {
        if (response.status === 401) {
          beforeSignIn?.()
          onSignIn()
        }
        throw new Error('Could not save your like. Please try again or sign in again.')
      }
      const result = await response.json()
      setState((current) => ({ ...current, liked: result.liked }))
    } catch (error) {
      setError(error.message || 'Could not save your like. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return {
    liked: state?.liked || false,
    ready: !account || Boolean(state),
    busy,
    error,
    requiresSignIn: !account,
    toggle,
  }
}

export default function PuzzleLike({ like, label, onSignIn }) {
  const { liked, ready, busy, error, toggle } = like
  return <div className="puzzle-like">
    <button className={`share-button ${label ? 'puzzle-like-label' : 'puzzle-icon-button'}`} type="button" aria-pressed={liked}
      aria-label={label || (liked ? 'Remove like from this puzzle' : 'Like this puzzle')}
      title={liked ? 'Remove like from this puzzle' : 'Like this puzzle'}
      aria-busy={busy}
      disabled={busy || !ready} onClick={() => toggle(onSignIn)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
      </svg>
      {label && <span>{label}</span>}
    </button>
    {error && <p role="status">{error}</p>}
  </div>
}
