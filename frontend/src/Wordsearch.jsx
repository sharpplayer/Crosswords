import { useEffect, useMemo, useRef, useState } from 'react'
import CompletionDialog from './CompletionDialog'
import PuzzleActions from './PuzzleActions'
import usePuzzleStorage from './usePuzzleStorage'
import useProgressSync from './useProgressSync'
import ProgressConflict from './ProgressConflict'

const key = (row, column) => `${row}-${column}`

function pathBetween(start, end) {
  if (!start || !end) return []
  const dr = end.row - start.row
  const dc = end.column - start.column
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return []
  const length = Math.max(Math.abs(dr), Math.abs(dc)) + 1
  return Array.from({ length }, (_, index) => ({ row: start.row + Math.sign(dr) * index, column: start.column + Math.sign(dc) * index }))
}

function stored(id) {
  try {
    return JSON.parse(localStorage.getItem(`wordsearch:${id}`) || '{}')
  } catch {
    return {}
  }
}

export default function Wordsearch({ puzzle, account, onCompletionChange, like }) {
  const preview = puzzle.access === 'PREVIEW'
  const id = preview ? `preview:${puzzle.puzzleId}` : puzzle.puzzleId
  const { storageWarning, saveProgress } = usePuzzleStorage()
  const [found, setFound] = useState(() => stored(id).found || {})
  const [breaks, setBreaks] = useState(() => (stored(id).breaks || []).filter(value => Number.isInteger(value)))
  const [start, setStart] = useState(null)
  const [end, setEnd] = useState(null)
  const [feedback, setFeedback] = useState([])
  const [busy, setBusy] = useState(false)
  const [completed, setCompleted] = useState(() => stored(id).completed === true)
  const syncValue = useMemo(() => ({ found, breaks, completed }), [found, breaks, completed])
  const sync = useProgressSync({ account, puzzle, value: syncValue,
    apply: (state) => { setFound(state.found || {}); setBreaks(state.breaks || []); setCompleted(state.completed === true) },
    hasProgress: (state) => Boolean(Object.keys(state.found || {}).length || (state.breaks || []).length || state.completed) })
  const [completionPrompt, setCompletionPrompt] = useState(null)
  const dragging = useRef(false)
  const cluesRef = useRef(null)
  const words = useMemo(() => [...puzzle.words].sort((a, b) => a.localeCompare(b)), [puzzle.words])
  const selected = pathBetween(start, end)
  const selectedKeys = new Set(selected.map(cell => key(cell.row, cell.column)))
  const used = new Set(Object.values(found).flat().map(cell => key(cell.row, cell.column)))
  const spare = puzzle.grid.flatMap((row, rowIndex) => [...row].map((letter, column) => ({ letter, row: rowIndex, column }))).filter(cell => !used.has(key(cell.row, cell.column)))
  const mysteryLength = puzzle.mysteryLength ?? (puzzle.slug === 'wordsearch-john-10' ? 18 : 0)
  const allFound = words.every(word => found[word])

  useEffect(() => {
    saveProgress(`wordsearch:${id}`, { found, breaks, completed })
  }, [id, found, breaks, completed])

  useEffect(() => {
    onCompletionChange(completed)
  }, [completed, onCompletionChange])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1000px)')
    const update = () => {
      if (cluesRef.current) cluesRef.current.open = !media.matches
    }
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    window.addEventListener('pointerup', finish)
    return () => window.removeEventListener('pointerup', finish)
  })

  function finish() {
    if (!dragging.current) return
    dragging.current = false
    const letters = selected.map(cell => puzzle.grid[cell.row][cell.column]).join('')
    const word = words.find(item => !found[item] && item === letters)
    const reverse = words.find(item => !found[item] && item === [...letters].reverse().join(''))
    if (word || reverse) {
      setFound(previous => ({ ...previous, [word || reverse]: selected }))
      setFeedback([])
    }
    setStart(null)
    setEnd(null)
  }

  function move(event) {
    if (!dragging.current) return
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-wordsearch-cell]')
    if (cell) setEnd({ row: Number(cell.dataset.row), column: Number(cell.dataset.column) })
  }

  function toggleBreak(index) {
    setBreaks(previous => previous.includes(index) ? previous.filter(value => value !== index) : [...previous, index])
    setFeedback([])
  }

  async function checkAnswers() {
    if (busy || completed) return
    if (!allFound) {
      setFeedback([{ part: 'grid', message: `${words.length - Object.keys(found).length} words remain. Find them before checking the mystery phrase.` }])
      return
    }
    setBusy(true)
    setFeedback([])
    try {
      const response = await fetch(puzzle.appearanceDate ? `/api/weekly/${puzzle.appearanceDate}/check` : `/api/puzzles/${id}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selections: Object.entries(found).map(([word, cells]) => ({ word, cells })), wordBreaks: breaks }),
      })
      if (!response.ok) throw new Error('Check failed')
      const result = await response.json()
      setFeedback(result.feedback || [])
      if (result.complete && result.correct) {
        setCompleted(true)
        setCompletionPrompt({ count: result.completionCount })
      }
    } catch {
      setFeedback([{ part: 'error', message: 'Could not check answers. Please try again.' }])
    } finally {
      setBusy(false)
    }
  }

  function retryPuzzle() {
    setFound({})
    setBreaks([])
    setFeedback([])
    setCompleted(false)
    setCompletionPrompt(null)
  }

  return <section className="wordsearch-page" onPointerUp={finish} onPointerCancel={finish}>
    <p>Drag across letters in any straight direction to find a word. Select a found word below to clear it and try another location.</p>
    <div className="wordsearch-layout">
      <div>
        <div className="wordsearch-grid-wrap">
        <div className="wordsearch-grid" style={{ '--columns': puzzle.grid[0].length }} onPointerMove={move}>
          {puzzle.grid.map((row, rowIndex) => [...row].map((letter, column) => {
            const cellKey = key(rowIndex, column)
            return <button key={cellKey} type="button" data-wordsearch-cell data-row={rowIndex} data-column={column}
              className={`wordsearch-cell${used.has(cellKey) ? ' found' : ''}${selectedKeys.has(cellKey) ? ' selecting' : ''}`}
              onPointerDown={event => { event.preventDefault(); dragging.current = true; setStart({ row: rowIndex, column }); setEnd({ row: rowIndex, column }) }}
              aria-label={`Row ${rowIndex + 1}, column ${column + 1}, ${letter}`}>
              {letter}
            </button>
          }))}
        </div>
        <svg className="wordsearch-lines" viewBox={`0 0 ${puzzle.grid[0].length} ${puzzle.grid.length}`} preserveAspectRatio="none" aria-hidden="true">
          {Object.entries(found).map(([word, cells]) => cells?.length > 0 && <line key={word} x1={cells[0].column + .5} y1={cells[0].row + .5} x2={cells[cells.length - 1].column + .5} y2={cells[cells.length - 1].row + .5} />)}
        </svg>
        </div>
        {puzzle.hasMysteryPhrase && <div className="wordsearch-mystery">
          <h2>Mystery phrase</h2>
          <p>Unused letters fill the boxes in reading order. Tap the last letter of each word to add or remove a word break.</p>
          <div className="wordsearch-spare" aria-label="Unused letters and word breaks">
            {Array.from({ length: mysteryLength }, (_, index) => <button type="button" key={index}
              className={`wordsearch-box${breaks.includes(index + 1) ? ' has-break' : ''}`}
              onClick={() => toggleBreak(index + 1)} disabled={index === mysteryLength - 1}
              aria-label={`Mystery letter ${index + 1}: ${spare[index]?.letter || 'empty'}${index < mysteryLength - 1 ? '; tap to toggle a word break after it' : ''}`}
              title={index < mysteryLength - 1 ? 'Toggle word break after this letter' : ''}>{spare[index]?.letter || ''}</button>)}
          </div>
        </div>}
      </div>
      <details className="all-clues wordsearch-clues" ref={cluesRef} open>
        <summary>Word list</summary>
        <div className="clue-list">
          {puzzle.clueNote && <p className="clues-note">{puzzle.clueNote}</p>}
          <ul>{words.map(word => <li key={word}>
            {found[word] ? <button type="button" className="wordsearch-found-word" onClick={() => { setFound(previous => { const next = { ...previous }; delete next[word]; return next }); setFeedback([]); setCompleted(false) }} aria-label={`Clear found word ${word}`} title="Clear this found word"><s>{word}</s> ×</button> : <span>{word}</span>}
          </li>)}</ul>
          {preview && <p>The rest of the word list is available with a subscription.</p>}
        </div>
      </details>
    </div>
    <PuzzleActions showProgress={!completed && !preview} storageWarning={storageWarning} account={account} completionOnly={completed && !Object.keys(found).length}>
      <div className="action-buttons">
        {completed ? <button className="primary-button retry-button" type="button" onClick={retryPuzzle}>Retry</button>
          : !preview && <button className="primary-button" type="button" disabled={busy} onClick={checkAnswers}>{busy ? 'Checking…' : 'Check answers'}</button>}
      </div>
      {!completed && <div role="status">{feedback.map(item => <p key={item.part}>{item.message}</p>)}</div>}
    </PuzzleActions>
    {completionPrompt && <CompletionDialog like={like} puzzle={puzzle} count={completionPrompt.count} onClose={() => setCompletionPrompt(null)} />}
    <ProgressConflict sync={sync} />
  </section>
}
