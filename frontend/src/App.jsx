import { useEffect, useRef, useState } from 'react'

export default function App() {
  const [isOpen, setIsOpen] = useState(false)
  const [showEmail, setShowEmail] = useState(false)
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [providersEnabled, setProvidersEnabled] = useState({ google: false })
  const [account, setAccount] = useState(null)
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

  function handleEmail(event) {
    event.preventDefault()
    if (!email.trim()) {
      return
    }
    setMessage('Email sign-in is being set up. No email has been sent yet.')
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="brand" href="/" aria-label="Crosswords home">
          <span className="brand-mark" aria-hidden="true">✣</span>
          <span>Crosswords</span>
        </a>
        <button className="login-button" type="button" onClick={() => setIsOpen(true)}>
          {account ? account.name || account.email || 'Account' : 'Log in / Register'}
        </button>
      </header>

      <main className="hero">
        <div className="hero-copy">
          <p className="eyebrow">A little time for words</p>
          <h1>Your next puzzle starts here.</h1>
          <p className="intro">Play the weekly crossword without an account. Sign in when you want to save your progress across devices.</p>
          <button className="primary-button" type="button" onClick={() => setIsOpen(true)}>
            Save progress across devices
          </button>
          <p className="quiet-note">Weekly puzzles will be free to play. More puzzles are on the way.</p>
        </div>
        <div className="crossword-card" aria-hidden="true">
          <div className="crossword-grid">
            {['W', 'O', 'R', 'D', 'S', 'A', '', 'I', '', 'H', 'V', 'E', 'R', 'B', 'A', 'E', '', 'D', '', 'R', 'S', 'O', 'L', 'V', 'E'].map((letter, index) => (
              <span className={letter ? 'square' : 'square blocked'} key={index}>{letter}</span>
            ))}
          </div>
          <p>Find your moment of clarity.</p>
        </div>
      </main>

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

            {!showEmail ? (
              <div className="sign-in-options">
                <button type="button" onClick={() => handleProvider('Google')}>Continue with Google</button>
                <button type="button" onClick={() => { setShowEmail(true); setMessage('') }}>Continue with email</button>
              </div>
            ) : (
              <form className="email-form" onSubmit={handleEmail}>
                <label htmlFor="email">Email address</label>
                <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
                <button className="primary-button" type="submit">Send sign-in link</button>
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
