import { useEffect, useRef, useState } from 'react'
import CompletionDialog from './CompletionDialog'
import PuzzleActions from './PuzzleActions'
import ProgressConflict from './ProgressConflict'
import VersePreview, { clueCitation } from './VersePreview'
import useProgressSync from './useProgressSync'
import usePuzzleStorage from './usePuzzleStorage'

function initialPlacements(key, count, availablePieces) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    if (Array.isArray(saved) && saved.length === count && saved.every((id) => id == null || availablePieces.some((piece) => piece.id === id)) && new Set(saved.filter((id) => id != null)).size === saved.filter((id) => id != null).length) {
      return saved
    }
  } catch { /* Start with an empty grid. */ }
  return Array(count).fill(null)
}

function ClueText({ clue, admin, onCitation, hasClue = true }) {
  if (!hasClue) return <>No across clues in this row.</>
  if (!clue) return <>Clue available with a subscription</>
  if (!admin) return <>{clue}</>
  const parts = clue.split(/(\((?:[1-3]\s*)?[A-Za-z]+(?:\s+[A-Za-z]+)*\s+\d{1,3}:\d{1,3}(?:\s*[-–]\s*\d{1,3})?\))/g)
  return <>{parts.map((part, index) => {
    const citation = clueCitation(part)
    return citation ? <button className="verse-reference" type="button" key={index} onClick={(event) => { event.stopPropagation(); onCitation(citation) }}>{part}</button> : <span key={index}>{part}</span>
  })}</>
}

function Piece({ piece, onPointerDown, selected, highlightedRow = -1, inGrid = false }) {
  return <button type="button" className={`jigsaw-piece${selected ? ' selected' : ''}`} onPointerDown={(event) => onPointerDown(event, piece.id, inGrid)} aria-label={`Piece ${piece.id + 1}, ${piece.cells.join(' ')}${inGrid ? ', double tap to return to pieces' : ''}`}>
    {piece.cells.join('').split('').map((cell, index) => <span className={`${cell === '#' ? 'blocked' : ''}${Math.floor(index / 3) === highlightedRow ? ' row-highlight' : ''}`} key={index}>{cell === '#' ? '' : cell}</span>)}
  </button>
}

export default function Jigsaw({ puzzle, account, onCompletionChange, like, admin }) {
  const columns = puzzle.grid[0].length / 3
  const rows = puzzle.grid.length / 3
  const count = columns * rows
  const key = `jigsaw:${puzzle.puzzleId}:${puzzle.appearanceDate || 'direct'}${puzzle.access === 'PREVIEW' ? ':preview' : ''}`
  const { storageWarning, saveProgress } = usePuzzleStorage()
  const [placements, setPlacements] = useState(() => initialPlacements(key, count, puzzle.pieces))
  const [completed, setCompleted] = useState(() => localStorage.getItem(`${key}:completed`) === 'true')
  const [selectedRow, setSelectedRow] = useState(0)
  const [selectedPiece, setSelectedPiece] = useState(null)
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const [prompt, setPrompt] = useState(null)
  const [citation, setCitation] = useState(null)
  const drag = useRef(null)
  const lastTap = useRef(null)
  const revision = useRef(0)
  const pieces = puzzle.pieces
  const sync = useProgressSync({ account, puzzle, value: { placements, completed },
    apply: (state) => { setPlacements(Array.isArray(state.placements) && state.placements.length === count ? state.placements.map((id) => puzzle.pieces.some((piece) => piece.id === id) ? id : null) : Array(count).fill(null)); setCompleted(state.completed === true) },
    hasProgress: (state) => state.completed === true || state.placements?.some((id) => id != null) })

  useEffect(() => { saveProgress(key, placements) }, [key, placements])
  useEffect(() => { saveProgress(`${key}:completed`, completed); onCompletionChange(completed) }, [key, completed, onCompletionChange])

  function place(pieceId, slot) {
    if (completed || slot < 0 || slot >= count) return
    revision.current += 1
    setFeedback('')
    setPlacements((current) => {
      const next = [...current]
      const old = next.indexOf(pieceId)
      const displaced = next[slot]
      next[slot] = pieceId
      if (old >= 0 && old !== slot) next[old] = displaced
      return next
    })
    setSelectedPiece(null)
  }

  function startDrag(event, pieceId, inGrid) {
    if (completed || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pieceId, inGrid, x: event.clientX, y: event.clientY }
    setSelectedPiece(pieceId)
  }

  function returnPiece(pieceId) {
    revision.current += 1
    setPlacements((current) => current.map((id) => id === pieceId ? null : id))
    setFeedback('')
    setSelectedPiece(null)
  }

  function endDrag(event) {
    if (!drag.current) return
    const { pieceId, inGrid, x, y } = drag.current
    drag.current = null
    if (Math.hypot(event.clientX - x, event.clientY - y) < 10) {
      const now = Date.now()
      if (inGrid && lastTap.current?.pieceId === pieceId && now - lastTap.current.time < 350) {
        lastTap.current = null
        returnPiece(pieceId)
      } else {
        lastTap.current = inGrid ? { pieceId, time: now } : null
      }
      return
    }
    lastTap.current = null
    const slot = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-jigsaw-slot]')
    if (slot) place(pieceId, Number(slot.dataset.jigsawSlot))
    else if (document.elementFromPoint(event.clientX, event.clientY)?.closest('.jigsaw-tray')) {
      returnPiece(pieceId)
    }
  }

  async function checkAnswers() {
    if (busy || completed) return
    if (placements.some((id) => id == null)) {
      setFeedback(`You have ${placements.filter((id) => id == null).length} pieces left to place.`)
      return
    }
    const checked = revision.current
    setBusy(true)
    try {
      const url = puzzle.appearanceDate ? `/api/weekly/${puzzle.appearanceDate}/check` : `/api/puzzles/${puzzle.puzzleId}/check`
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ placements }) })
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (revision.current !== checked) return
      setFeedback(result.feedback?.[0]?.message || '')
      if (result.complete && result.correct) {
        setCompleted(true)
        setPrompt({ count: result.completionCount })
      }
    } catch { setFeedback('Could not check answers. Please try again.') }
    finally { setBusy(false) }
  }

  function retry() {
    revision.current += 1
    setPlacements(Array(count).fill(null))
    setCompleted(false)
    setFeedback('')
  }

  function selectSlotRow(event, slot) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const rowOffset = Math.max(0, Math.min(2, Math.floor((event.clientY - bounds.top) / bounds.height * 3)))
    const row = Math.floor(slot / columns) * 3 + rowOffset
    setSelectedRow(row)
  }

  const rowClue = puzzle.clues.across[String(selectedRow + 1)]
  return <section className="play-area jigsaw-play" aria-labelledby="puzzle-title" onPointerUp={endDrag} onPointerCancel={() => { drag.current = null }}>
    <div className="puzzle-intro"><div className="puzzle-intro-text"><p className="eyebrow">Jigsaw · {puzzle.appearanceDate}</p><h1 id="puzzle-title" className="visually-hidden">{puzzle.title}</h1>{puzzle.note && <p className="puzzle-note">{puzzle.note}</p>}</div></div>
    <div className="jigsaw-layout">
      <div className="jigsaw-board" style={{ '--jigsaw-columns': columns }} role="grid" aria-label="Jigsaw grid">
        {Array.from({ length: count }, (_, slot) => <div key={slot} data-jigsaw-slot={slot} className="jigsaw-slot" onClick={(event) => { selectSlotRow(event, slot); if (!event.target.closest('.jigsaw-piece') && selectedPiece != null) place(selectedPiece, slot) }}>
          {placements[slot] == null ? <span className="jigsaw-empty" aria-label={`Empty position ${slot + 1}`}>{Array.from({ length: 9 }, (_, index) => { const row = Math.floor(slot / columns) * 3 + Math.floor(index / 3); return <span className={selectedRow === row ? 'row-highlight' : ''} key={index} /> })}</span> : <Piece piece={puzzle.pieces[placements[slot]]} onPointerDown={startDrag} selected={selectedPiece === placements[slot]} highlightedRow={selectedRow >= Math.floor(slot / columns) * 3 && selectedRow < Math.floor(slot / columns) * 3 + 3 ? selectedRow % 3 : -1} inGrid />}
        </div>)}
      </div>
      <div className="jigsaw-tools">
        <div className="selected-clue" aria-live="polite"><strong>Row {selectedRow + 1}</strong><span><ClueText clue={rowClue} hasClue={Object.hasOwn(puzzle.clues.across, String(selectedRow + 1))} admin={admin} onCitation={setCitation} /></span></div>
        <h2 className="jigsaw-tray-heading">Pieces</h2>
        <div className="jigsaw-tray" aria-label="Pieces to place">{pieces.filter((piece) => !placements.includes(piece.id)).map((piece) => <Piece key={piece.id} piece={piece} onPointerDown={startDrag} selected={selectedPiece === piece.id} />)}</div>
      </div>
      <details className="all-clues"><summary>Clues for every row</summary><div className="clue-list">{puzzle.grid.map((_, row) => <div key={row}><button type="button" onClick={() => setSelectedRow(row)}><strong>{row + 1}.</strong></button> <ClueText clue={puzzle.clues.across[String(row + 1)]} hasClue={Object.hasOwn(puzzle.clues.across, String(row + 1))} admin={admin} onCitation={setCitation} /></div>)}</div></details>
      <PuzzleActions showProgress={!completed && puzzle.access !== 'PREVIEW'} storageWarning={storageWarning} account={account} completionOnly={false}><div className="action-buttons">{completed ? <button className="primary-button retry-button" onClick={retry}>Retry</button> : puzzle.access !== 'PREVIEW' && <button className="primary-button" disabled={busy} onClick={checkAnswers}>{busy ? 'Checking…' : 'Check answers'}</button>}</div>{feedback && <p role="status">{feedback}</p>}</PuzzleActions>
    </div>
    {prompt && <CompletionDialog like={like} puzzle={puzzle} count={prompt.count} onClose={() => setPrompt(null)} />}
    {citation && <VersePreview citation={citation} onClose={() => setCitation(null)} />}
    <ProgressConflict sync={sync} />
  </section>
}
