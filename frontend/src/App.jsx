import { useEffect, useRef, useState } from 'react'
import Crossword from './Crossword'
import ArchiveNotice from './ArchiveNotice'
import Riddle from './Riddle'
import Wordsearch from './Wordsearch'
import Codeword from './Codeword'
import Jigsaw from './Jigsaw'
import PuzzleSearch from './PuzzleSearch'
import CrosswordDesigner from './CrosswordDesigner'
import PuzzleLike, { usePuzzleLike } from './PuzzleLike'

export default function App() {
  const isSearch = window.location.pathname === '/search'
  const isDesigner = window.location.pathname === '/design'
  const directId = window.location.pathname.match(/^\/puzzles\/([a-f0-9-]+)$/i)?.[1]
  const expiredPreview = directId && new URLSearchParams(window.location.search).get('expiredPreview') === 'true'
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
  const [checkingAccount, setCheckingAccount] = useState(true)
  const [weeklyPuzzle, setWeeklyPuzzle] = useState(null)
  const [weeklyError, setWeeklyError] = useState('')
  const [completed, setCompleted] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const dialogRef = useRef(null)
  const like = usePuzzleLike({ puzzleId: weeklyPuzzle?.puzzleId, account, onSignIn: () => setIsOpen(true) })

  useEffect(() => {
    fetch('/api/account/providers')
      .then((response) => response.json())
      .then(setProvidersEnabled)
      .catch(() => setProvidersEnabled({ google: false }))

    fetch('/api/account/me')
      .then((response) => response.ok ? response.json() : null)
      .then(setAccount)
      .catch(() => setAccount(null))
      .finally(() => setCheckingAccount(false))
  }, [])

  useEffect(() => {
    if (verifyToken || isSearch || isDesigner) return
    const controller = new AbortController()
    setWeeklyPuzzle(null)
    setWeeklyError('')
    setCompleted(false)
    const date = window.location.pathname.match(/^\/weekly\/(\d{4}-\d{2}-\d{2})$/)?.[1]
    const load = async () => {
      try {
        let appearanceDate = date
        if (!appearanceDate && !directId) {
          const featured = await fetch('/api/featured/weekly', { signal: controller.signal })
          if (!featured.ok) throw new Error('No weekly puzzle is available yet.')
          appearanceDate = (await featured.json()).appearanceDate
        }
        const response = await fetch(directId ? `/api/puzzles/${directId}${expiredPreview ? '?expiredPreview=true' : ''}` : `/api/weekly/${appearanceDate}`, { signal: controller.signal })
        if (!response.ok) throw new Error(directId && [401, 403].includes(response.status) ? 'Sign in with an active subscription to open this puzzle.' : 'This puzzle is unavailable.')
        setWeeklyPuzzle(await response.json())
      } catch (error) {
        if (error.name !== 'AbortError') setWeeklyError(error.message || 'Could not load the weekly puzzle.')
      }
    }
    load()
    return () => controller.abort()
  }, [verifyToken, isSearch, isDesigner, directId, expiredPreview, account])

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
      const me = await fetch('/api/account/me')
      setAccount(me.ok ? await me.json() : result)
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

  async function sharePuzzle() {
    setShareMessage('')
    const url = `${window.location.origin}${directId ? `/puzzles/${weeklyPuzzle.puzzleId}` : `/weekly/${weeklyPuzzle.appearanceDate}`}`
    try {
      if (navigator.share) {
        await navigator.share({ title: weeklyPuzzle.title, text: 'Try this week’s puzzle', url })
      } else {
        await navigator.clipboard.writeText(url)
        setShareMessage('Puzzle link copied.')
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setShareMessage('Could not share the puzzle. Copy the link from your address bar instead.')
      }
    }
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">✣</span>
          <span>{weeklyPuzzle?.type === 'tangle' ? 'Tangle' : weeklyPuzzle?.title || 'Crosswords'}</span>
        </div>
        <div className="header-actions" role="group" aria-label="Puzzle and account">
          {weeklyPuzzle && !verifyToken && <>
            <PuzzleLike like={like} />
            {!weeklyPuzzle.underTest && <button className="share-button puzzle-icon-button" type="button" onClick={sharePuzzle} aria-label="Share puzzle" title="Share puzzle">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 15V3m-4 4 4-4 4 4M5 11v9h14v-9" />
              </svg>
            </button>}
            <span className={`completion-icon puzzle-icon-button${completed ? ' is-completed' : ''}`} role="img" aria-label={completed ? 'Puzzle completed' : 'Puzzle not yet completed'} title={completed ? 'Puzzle completed' : 'Puzzle not yet completed'}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill={completed ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="m7.5 12 3 3 6-6" stroke={completed ? '#fffdf8' : 'currentColor'} />
              </svg>
            </span>
          </>}
          {(isSearch || isDesigner) && account?.admin && <a className="share-button puzzle-icon-button" href="/design" aria-label="Design puzzle" title="Design puzzle">✎</a>}
          {(isSearch || isDesigner) ? <a className="share-button puzzle-icon-button search-button" href={isDesigner ? '/search' : '/'} aria-label={isDesigner ? 'Search puzzles' : 'Home'} title={isDesigner ? 'Search puzzles' : 'Home'}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8" />
            </svg>
          </a> : (account?.subscriber || account?.admin || account?.tester) && <a className="share-button puzzle-icon-button search-button" href="/search" aria-label="Search puzzles" title="Search puzzles">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
          </a>}
          {!checkingAccount && <button className={`login-button account-button${account ? ' puzzle-icon-button' : ''}`} type="button" onClick={() => setIsOpen(true)} aria-label={account ? 'Your account' : 'Log in or register'} title={account ? 'Your account' : 'Log in or register'}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
            </svg>
            {!account && <span>Log in</span>}
          </button>}
        </div>
      </header>
      {weeklyPuzzle?.access === 'PREVIEW' && <ArchiveNotice onSignIn={() => setIsOpen(true)} />}
      {shareMessage && <p className="header-message" role="status">{shareMessage}</p>}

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
      ) : isSearch ? <PuzzleSearch account={account} onSignIn={() => setIsOpen(true)} /> : isDesigner ? (
        checkingAccount
          ? <main className="designer-page"><p role="status">Checking your sign-in…</p></main>
          : <CrosswordDesigner account={account} />
      ) : <main>
        {weeklyPuzzle ? (weeklyPuzzle.type === 'codeword'
        ? <Codeword key={`${weeklyPuzzle.puzzleId}:${weeklyPuzzle.access}`} puzzle={weeklyPuzzle} account={account} onCompletionChange={setCompleted} like={like} />
        : weeklyPuzzle.type === 'jigsaw'
        ? <Jigsaw key={`${weeklyPuzzle.puzzleId}:${weeklyPuzzle.access}`} puzzle={weeklyPuzzle} account={account} onCompletionChange={setCompleted} like={like} admin={account?.admin === true} />
        : weeklyPuzzle.type === 'wordsearch'
        ? <Wordsearch key={`${weeklyPuzzle.puzzleId}:${weeklyPuzzle.access}`} puzzle={weeklyPuzzle} account={account} onCompletionChange={setCompleted} like={like} />
          : weeklyPuzzle.type === 'riddle'
          ? <Riddle key={weeklyPuzzle.appearanceDate} puzzle={weeklyPuzzle} account={account} onCompletionChange={setCompleted} like={like} />
          : <Crossword key={`${weeklyPuzzle.puzzleId}:${weeklyPuzzle.appearanceDate}:${weeklyPuzzle.access}`} puzzle={weeklyPuzzle} account={account} onCompletionChange={setCompleted} like={like} admin={account?.admin === true} />) : (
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
            <h2 id="sign-in-title">{account ? 'Your account' : 'Log in or register'}</h2>
            {account && <p className="account-name">{account.name || account.email}</p>}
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
