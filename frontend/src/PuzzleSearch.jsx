import { useEffect, useState } from 'react'

const puzzleTypeNames = { crossword: 'Crossword', riddle: 'Riddle', story: 'Story Crossword', wordsearch: 'Wordsearch', tangle: 'Tangle Crossword', codeword: 'Codeword', jigsaw: 'Jigsaw' }

export default function PuzzleSearch({ account, onSignIn }) {
  const [filters, setFilters] = useState({ name: '', type: '', completed: 'all', sort: 'recent', releaseStatus: 'released', page: 0 })
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [savingRelease, setSavingRelease] = useState(null)
  const [releaseMessage, setReleaseMessage] = useState('')
  const [testerEmail, setTesterEmail] = useState('')
  const [testerAccess, setTesterAccess] = useState('grant')
  const [savingTester, setSavingTester] = useState(false)
  const [testerMessage, setTesterMessage] = useState('')
  const canTest = account?.admin || account?.tester
  const canSearch = account?.subscriber || canTest
  useEffect(() => {
    if (!canSearch) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/puzzles?${new URLSearchParams(filters)}`, { signal: controller.signal })
        if (!response.ok) throw new Error(response.status === 403 ? 'An active subscription is required.' : 'Could not load puzzles. Please try again.')
        setResult(await response.json())
      } catch (error) {
        if (error.name !== 'AbortError') setError(error.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [canSearch, filters])

  function update(key, value) {
    setFilters(previous => ({ ...previous, [key]: value, page: 0 }))
  }

  async function saveAdminUpdate(url, body) {
    return fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', [result.csrfHeader]: result.csrfToken },
      body: JSON.stringify(body),
    })
  }

  async function changeRelease(puzzle, released) {
    setSavingRelease(puzzle.puzzleId)
    setReleaseMessage('')
    try {
      const response = await saveAdminUpdate(`/api/puzzles/${puzzle.puzzleId}/release`, { released })
      if (!response.ok) throw new Error()
      setReleaseMessage(released ? 'Puzzle released.' : 'Puzzle moved back under test.')
      setResult(previous => previous ? { ...previous, items: previous.items
        .filter(item => filters.releaseStatus === 'any' || item.puzzleId !== puzzle.puzzleId)
        .map(item => item.puzzleId === puzzle.puzzleId ? { ...item, released } : item) } : previous)
      setFilters(previous => ({ ...previous, page: 0 }))
    } catch {
      setReleaseMessage('Could not change the release status. Please try again.')
    } finally {
      setSavingRelease(null)
    }
  }

  async function changeTester(event) {
    event.preventDefault()
    setSavingTester(true)
    setTesterMessage('')
    try {
      const tester = testerAccess === 'grant'
      const response = await saveAdminUpdate('/api/account/tester', { email: testerEmail, tester })
      if (response.status === 404) {
        setTesterMessage('No account found for that email address.')
        return
      }
      if (!response.ok) throw new Error()
      setTesterMessage(tester ? 'Tester access granted.' : 'Tester access removed.')
    } catch {
      setTesterMessage('Could not change tester access. Please try again.')
    } finally {
      setSavingTester(false)
    }
  }

  return <main className="puzzle-search">
    <h1>Find a puzzle</h1>
    {!canSearch ? <>
      <p>{account ? 'An active subscription or tester access is required to search puzzles.' : 'Sign in to search puzzles.'}</p>
      {!account && <button className="primary-button" onClick={onSignIn}>Sign in</button>}
    </> : <>
      <div className="search-filters">
        <label>Name contains<input type="search" maxLength={240} value={filters.name} onChange={event => update('name', event.target.value)} placeholder="Search puzzle names" /></label>
        <label>Type<select value={filters.type} onChange={event => update('type', event.target.value)}>
          <option value="">All types</option><option value="codeword">Codeword</option><option value="crossword">Crossword</option><option value="jigsaw">Jigsaw</option><option value="riddle">Riddle</option><option value="story">Story Crossword</option><option value="tangle">Tangle Crossword</option><option value="wordsearch">Wordsearch</option>
        </select></label>
        <label>My completion<select value={filters.completed} onChange={event => update('completed', event.target.value)}>
          <option value="all">All puzzles</option><option value="yes">Completed by me</option><option value="no">Not completed by me</option>
        </select></label>
        <label>Sort by<select value={filters.sort} onChange={event => update('sort', event.target.value)}>
          <option value="recent">Recently added</option><option value="likes">Most liked</option><option value="incomplete">Incomplete first</option>
        </select></label>
        {canTest && <label>Release status<select value={filters.releaseStatus} onChange={event => update('releaseStatus', event.target.value)}>
          <option value="released">Released</option><option value="underTest">Under test</option><option value="any">Any release status</option>
        </select></label>}
      </div>
      {account.admin && <details className="tester-access">
        <summary>Manage tester access</summary>
        <form onSubmit={changeTester}>
          <label>Account email<input required type="email" maxLength={320} value={testerEmail} onChange={event => setTesterEmail(event.target.value)} /></label>
          <label>Action<select value={testerAccess} onChange={event => setTesterAccess(event.target.value)}>
            <option value="grant">Grant tester access</option><option value="remove">Remove tester access</option>
          </select></label>
          <button className="share-button" disabled={savingTester || !result?.csrfToken}>Save</button>
        </form>
        {testerMessage && <p role="status">{testerMessage}</p>}
      </details>}
      {canTest && !account.subscriber && !account.admin && filters.releaseStatus === 'released' && <p>Choose Under test to see puzzles available to testers.</p>}
      {releaseMessage && <p role="status">{releaseMessage}</p>}
      {error && <p role="alert">{error} <button onClick={() => setFilters({ ...filters })}>Retry</button></p>}
      <div aria-live="polite">{loading ? 'Searching…' : !error && result ? `${result.total} puzzles found` : ''}</div>
      {!loading && !error && result && <>
        <ul className="search-results">{result.items.map(puzzle => <li key={puzzle.puzzleId}>
          <a href={puzzle.url}><strong>{puzzle.title}</strong><span>{puzzleTypeNames[puzzle.type] || puzzle.type} · {puzzle.completed ? 'Completed' : 'Not completed'}</span>
            {account.admin && <span>{puzzle.likes} likes · {puzzle.completions} completions</span>}
          </a>
          {account.admin && <a className="expired-preview-link" href={`${puzzle.url}?expiredPreview=true`} aria-label={`Preview ${puzzle.title} in expired mode`} title="Preview expired mode">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
          </a>}
          {account.admin && <label className="puzzle-release"><input type="checkbox" checked={puzzle.released} disabled={savingRelease !== null} onChange={event => changeRelease(puzzle, event.target.checked)} /> Released</label>}
        </li>)}</ul>
        {result.total === 0 && <p>No puzzles match these filters.</p>}
        <nav className="search-pagination" aria-label="Search pages">
          <button disabled={filters.page === 0} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button>
          <span>Page {filters.page + 1} of {Math.max(1, Math.ceil(result.total / result.size))}</span>
          <button disabled={(filters.page + 1) * result.size >= result.total} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button>
        </nav>
      </>}
    </>}
  </main>
}
