import { useEffect, useState } from 'react'

const puzzleTypeNames = { crossword: 'Crossword', riddle: 'Riddle', story: 'Story Crossword', wordsearch: 'Wordsearch' }

export default function PuzzleSearch({ account, onSignIn }) {
  const [filters, setFilters] = useState({ name: '', type: '', completed: 'all', sort: 'recent', page: 0 })
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!account?.subscriber) return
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
  }, [account, filters])

  function update(key, value) {
    setFilters(previous => ({ ...previous, [key]: value, page: 0 }))
  }

  return <main className="puzzle-search">
    <h1>Find a puzzle</h1>
    {!account?.subscriber ? <>
      <p>{account ? 'An active subscription is required to search puzzles.' : 'Sign in with your subscriber account to search puzzles.'}</p>
      {!account && <button className="primary-button" onClick={onSignIn}>Sign in</button>}
    </> : <>
      <div className="search-filters">
        <label>Name contains<input type="search" maxLength={240} value={filters.name} onChange={event => update('name', event.target.value)} placeholder="Search puzzle names" /></label>
        <label>Type<select value={filters.type} onChange={event => update('type', event.target.value)}>
          <option value="">All types</option><option value="crossword">Crossword</option><option value="story">Story Crossword</option><option value="riddle">Riddle</option><option value="wordsearch">Wordsearch</option>
        </select></label>
        <label>My completion<select value={filters.completed} onChange={event => update('completed', event.target.value)}>
          <option value="all">All puzzles</option><option value="yes">Completed by me</option><option value="no">Not completed by me</option>
        </select></label>
        <label>Sort by<select value={filters.sort} onChange={event => update('sort', event.target.value)}>
          <option value="recent">Recently added</option><option value="likes">Most liked</option><option value="incomplete">Incomplete first</option>
        </select></label>
      </div>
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
