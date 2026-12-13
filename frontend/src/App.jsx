import { useEffect, useRef, useState } from 'react'
import Crossword from './Crossword'
import Riddle from './Riddle'

export default function App() {
  const [isOpen, setIsOpen] = useState(false)
  const [showEmail, setShowEmail] = useState(false)
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [verifyToken, setVerifyToken] = useState(() =>
    window.location.pathname === '/sign-in/verify'
      ? new URLSearchParams(window.location.hash.slice(1)).get('token')
      : null
  )
  const [providersEnabled, setProvidersEnabled] = useState({ google: false })
  const [account, setAccount] = useState(null)
  const [weeklyPuzzle, setWeeklyPuzzle] = useState(null)
  const [weeklyError, setWeeklyError] = useState('')
  const dialogRef = useRef(null)

  useEffect(() => {
    fetch('/api/account/providers')
      .then((response) => response.json())
      .then(setProvidersEnabled)
      .catch(() => setProvidersEnabled({ google: false }))

    fetch('/api/account/me')
      .then((response) => response.ok ? response.json() : null)
      .then(setAccount)
      .catch(() => setAccount(null))
  }, [])

  useEffect(() => {
    if (verifyToken) return
    const date = window.location.pathname.match(/^\/weekly\/(\d{4}-\d{2}-\d{2})$/)?.[1]
    const load = async () => {
      try {
        let appearanceDate = date
        if (!appearanceDate) {
          const featured = await fetch('/api/featured/weekly')
          if (!featured.ok) throw new Error('No weekly puzzle is available yet.')
          appearanceDate = (await featured.json()).appearanceDate
        }
        const response = await fetch(`/api/weekly/${appearanceDate}`)
        if (!response.ok) throw new Error('This weekly puzzle is unavailable.')
        setWeeklyPuzzle(await response.json())
      } catch (error) {
        setWeeklyError(error.message || 'Could not load the weekly puzzle.')
      }
    }
    load()
  }, [verifyToken])

  useEffect(() => {
    if (isOpen) {
      dialogRef.current?.focus()
    }
  }, [isOpen])

  function closeDialog() {
    setIsOpen(false)
    setShowEmail(false)
    setMessage('')
  }

  function handleProvider(provider) {
    if (!providersEnabled[provider.toLowerCase()]) {
      setMessage(`${provider} sign-in needs provider credentials before it can be used.`)
      return
    }

    window.location.assign(`/oauth2/authorization/${provider.toLowerCase()}`)
  }

  async function handleEmail(event) {
    event.preventDefault()
    if (!email.trim()) {
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/auth/email/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const result = await response.json()
      setMessage(result.message || (response.ok ? 'Check your inbox for a sign-in link.' : 'Could not send a sign-in link.'))
    } catch {
      setMessage('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerify() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/auth/email/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: verifyToken }),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.message || 'This sign-in link is invalid or has expired.')
        return
      }
      setAccount(result)
      setVerifyToken(null)
      window.history.replaceState(null, '', '/')
      setMessage('You are signed in.')
    } catch {
      setMessage('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setBusy(true)
    try {
      const response = await fetch('/api/account/logout', { method: 'POST' })
      if (!response.ok) {
        setMessage('Could not sign out. Please try again.')
        return
      }
      setAccount(null)
      closeDialog()
    } catch {
      setMessage('Could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">✣</span>
          <span>{weeklyPuzzle?.title || 'Crosswords'}</span>
        </div>
        <button className="login-button" type="button" onClick={() => setIsOpen(true)}>
          {account ? account.name || account.email || 'Account' : 'Log in / Register'}
        </button>
      </header>

      {verifyToken ? (
        <main className="verify-page">
          <p className="eyebrow">One more step</p>
          <h1>Continue signing in</h1>
          <p>Use this one-time link to sign in to Crosswords on this browser.</p>
          <button className="primary-button" type="button" disabled={busy} onClick={handleVerify}>
            {busy ? 'Signing in…' : 'Continue signing in'}
          </button>
          {message && <p className="status-message" role="status">{message}</p>}
        </main>
      ) : <main>
        {weeklyPuzzle ? (weeklyPuzzle.type === 'riddle'
          ? <Riddle key={weeklyPuzzle.appearanceDate} puzzle={weeklyPuzzle} onSignIn={() => setIsOpen(true)} />
          : <Crossword key={weeklyPuzzle.appearanceDate} puzzle={weeklyPuzzle} onSignIn={() => setIsOpen(true)} />) : (
          <section className="weekly-empty">
            <p className="eyebrow">Weekly crossword</p>
            <h1>{weeklyError || 'Loading this week’s puzzle…'}</h1>
            {weeklyError && <a href="/">Return home</a>}
          </section>
        )}
      </main>}

      {isOpen && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            closeDialog()
          }
        }}>
          <section
            className="sign-in-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sign-in-title"
            tabIndex={-1}
            ref={dialogRef}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                closeDialog()
              }
            }}
          >
            <button className="close-button" type="button" aria-label="Close" onClick={closeDialog}>×</button>
            <p className="eyebrow">Your account</p>
            <h2 id="sign-in-title">Log in or register</h2>
            <p className="dialog-intro">{account ? `Signed in with ${account.provider}.` : 'Choose how to sign in. You can play weekly puzzles without an account.'}</p>

            {account ? (
              <button className="primary-button" type="button" disabled={busy} onClick={handleLogout}>Sign out</button>
            ) : !showEmail ? (
              <div className="sign-in-options">
                <button type="button" onClick={() => handleProvider('Google')}>Continue with Google</button>
                <button type="button" onClick={() => { setShowEmail(true); setMessage('') }}>Continue with email</button>
              </div>
            ) : (
              <form className="email-form" onSubmit={handleEmail}>
                <label htmlFor="email">Email address</label>
                <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
                <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send sign-in link'}</button>
                <button className="back-button" type="button" onClick={() => { setShowEmail(false); setMessage('') }}>Back to sign-in options</button>
              </form>
            )}
            {message && <p className="status-message" role="status">{message}</p>}
            <p className="dialog-footer">A paid subscription for daily puzzles will be a separate choice.</p>
          </section>
        </div>
      )}
    </div>
  )
}
