import { useEffect, useRef, useState } from 'react'

function snapshot(value) {
  return value?.completed === true ? { completed: true } : value
}

function signature(value) {
  return JSON.stringify(snapshot(value))
}

export default function useProgressSync({ account, puzzle, value, apply, hasProgress }) {
  const [conflict, setConflict] = useState(null)
  const [syncError, setSyncError] = useState('')
  const valueRef = useRef(value)
  const applyRef = useRef(apply)
  const hasProgressRef = useRef(hasProgress)
  const session = useRef(null)
  valueRef.current = value
  applyRef.current = apply
  hasProgressRef.current = hasProgress

  const appearance = puzzle.appearanceDate || 'direct'
  const url = `/api/puzzles/${puzzle.puzzleId}/progress?appearance=${encodeURIComponent(appearance)}`
  const enabled = Boolean(account) && puzzle.access !== 'PREVIEW'

  useEffect(() => {
    if (!enabled) {
      session.current = null
      setConflict(null)
      return
    }
    const state = { version: 0, csrfHeader: '', csrfToken: '', ready: false, busy: false, conflicted: false, disposed: false, skip: null, lastSaved: null }
    session.current = state

    async function load() {
      try {
        const response = await fetch(url, { cache: 'no-store' })
        if (!response.ok) throw new Error('Could not load account progress.')
        const remote = await response.json()
        if (state.disposed) return
        state.version = remote.version
        state.csrfHeader = remote.csrfHeader
        state.csrfToken = remote.csrfToken
        state.ready = true
        const local = valueRef.current
        if (remote.version > 0 && signature(local) !== signature(remote.state)) {
          if (hasProgressRef.current(local)) {
            state.conflicted = true
            setConflict(remote)
          } else {
            state.skip = signature(remote.state)
            state.lastSaved = state.skip
            applyRef.current(remote.state)
          }
        } else if (remote.version > 0) {
          state.lastSaved = signature(remote.state)
        } else if (remote.version === 0 && hasProgressRef.current(local)) {
          void save(state, local)
        }
        setSyncError('')
      } catch {
        if (!state.disposed) setSyncError('Could not load account progress. Your entries remain on this device.')
      }
    }

    async function checkNewer() {
      if (state.disposed || state.busy) return
      if (!state.ready) {
        await load()
        return
      }
      try {
        const response = await fetch(url, { cache: 'no-store' })
        if (!response.ok) return
        const remote = await response.json()
        if (state.disposed || remote.version <= state.version) return
        state.version = remote.version
        if (signature(valueRef.current) !== signature(remote.state)) {
          state.conflicted = true
          setConflict(remote)
        }
      } catch {
        // The next save also checks the server version.
      }
    }

    function onFocus() {
      void checkNewer()
    }
    window.addEventListener('focus', onFocus)
    void load()
    return () => {
      state.disposed = true
      window.removeEventListener('focus', onFocus)
    }
  }, [enabled, url])

  async function save(state, latest) {
    if (!state.ready || state.busy || state.conflicted || state.disposed) return
    state.busy = true
    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', [state.csrfHeader]: state.csrfToken },
        body: JSON.stringify({ version: state.version, state: snapshot(latest) }),
      })
      const result = await response.json()
      if (state.disposed) return
      if (response.status === 409) {
        state.version = result.version
        state.conflicted = true
        setConflict(result)
      } else if (!response.ok) {
        throw new Error('Could not sync progress. Your entries remain on this device.')
      } else {
        state.version = result.version
        state.lastSaved = signature(latest)
        setSyncError('')
      }
    } catch {
      if (!state.disposed) setSyncError('Could not sync progress. Your entries remain on this device.')
    } finally {
      state.busy = false
      if (!state.disposed && !state.conflicted && signature(valueRef.current) !== signature(latest)) {
        setTimeout(() => {
          if (!state.disposed && !state.busy) void save(state, valueRef.current)
        }, 800)
      }
    }
  }

  useEffect(() => {
    const state = session.current
    if (!enabled || !state?.ready || conflict) return
    const serialized = signature(value)
    if (state.skip === serialized) {
      state.skip = null
      return
    }
    if (serialized === state.lastSaved || (state.version === 0 && !hasProgressRef.current(value))) return
    const timer = setTimeout(() => {
      if (!state.disposed && !state.busy) void save(state, valueRef.current)
    }, 800)
    return () => clearTimeout(timer)
  }, [value, enabled, conflict])

  function useNewer() {
    const state = session.current
    if (!state || !conflict) return
    state.skip = signature(conflict.state)
    state.lastSaved = state.skip
    state.version = conflict.version
    state.conflicted = false
    applyRef.current(conflict.state)
    setConflict(null)
  }

  function keepMine() {
    const state = session.current
    if (!state || !conflict) return
    state.version = conflict.version
    state.conflicted = false
    setConflict(null)
    void save(state, valueRef.current)
  }

  return { conflict, syncError, useNewer, keepMine }
}
