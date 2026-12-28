import { useEffect, useMemo, useRef, useState } from 'react'
import CompletionDialog from './CompletionDialog'
import PuzzleActions from './PuzzleActions'
import ProgressConflict from './ProgressConflict'
import useProgressSync from './useProgressSync'
import usePuzzleStorage from './usePuzzleStorage'

const codewordVerseNumbers = [
  [8, 16, 12, 20, 0, 21, 16, 20, 23, 0, 2, 9, 0, 0, 19],
  [3, 19, 14, 7, 0, 4, 16, 0, 14, 8, 0, 7, 19, 4, 15],
]
const codewordHintLetters = ['N', 'A', 'R']

function stored(id) {
  try {
    return JSON.parse(localStorage.getItem(`codeword:${id}`) || '{}')
  } catch {
    return {}
  }
}

function revealedHints(value) {
  if (Array.isArray(value)) return value.filter(index => Number.isInteger(index) && index >= 0 && index < 3)
  return Number.isInteger(value) ? [0, 1, 2].slice(0, value) : []
}

export default function Codeword({ puzzle, account, onCompletionChange, like }) {
  const preview = puzzle.access === 'PREVIEW'
  const id = `${puzzle.puzzleId}${puzzle.access === 'PREVIEW' ? ':preview' : ''}`
  const saved = useMemo(() => stored(id), [id])
  const [key, setKey] = useState(() => saved.key || {})
  const [verse, setVerse] = useState(() => saved.verse || {})
  const [revealed, setRevealed] = useState(() => revealedHints(saved.revealed))
  const [completed, setCompleted] = useState(() => saved.completed === true)
  const [feedback, setFeedback] = useState([])
  const [busy, setBusy] = useState(false)
  const [completionPrompt, setCompletionPrompt] = useState(null)
  const [focusedCell, setFocusedCell] = useState(null)
  const [keyboardDismissed, setKeyboardDismissed] = useState(false)
  const [mobileKeyboard, setMobileKeyboard] = useState(() => window.matchMedia('(max-width: 620px)').matches)
  const inputRefs = useRef({})
  const { storageWarning, saveProgress } = usePuzzleStorage()
  const syncValue = useMemo(() => ({ key, verse, revealed, completed }), [key, verse, revealed, completed])
  const sync = useProgressSync({ account, puzzle, value: syncValue,
    apply: state => { setKey(state.key || {}); setVerse(state.verse || {}); setRevealed(revealedHints(state.revealed)); setCompleted(state.completed === true) },
    hasProgress: state => Boolean(Object.keys(state.key || {}).length || Object.keys(state.verse || {}).length || revealedHints(state.revealed).length || state.completed) })
  const lockedNumbers = new Set((puzzle.hints || []).filter((_, index) => revealed.includes(index)))
  const verseNumbers = puzzle.verseNumbers || (puzzle.puzzleId === '7f8193bd-f21b-4ee8-95bd-171ee360535a' ? codewordVerseNumbers : [])
  const hintLetters = puzzle.hintLetters || (puzzle.puzzleId === '7f8193bd-f21b-4ee8-95bd-171ee360535a' ? codewordHintLetters : [])
  const gridCells = useMemo(() => (puzzle.grid || []).flatMap((row, rowIndex) => row.map((number, column) => number ? `grid-${rowIndex}-${column}` : null).filter(Boolean)), [puzzle.grid])
  const keyCells = useMemo(() => Array.from({ length: 26 }, (_, index) => `key-${index + 1}`), [])
  const verseCells = useMemo(() => (puzzle.versePattern || []).flatMap((row, rowIndex) => [...row].map((cell, column) => cell === '#' ? null : `verse-${rowIndex}-${column}`).filter(Boolean)), [puzzle.versePattern])

  useEffect(() => { saveProgress(`codeword:${id}`, syncValue) }, [id, syncValue])
  useEffect(() => { onCompletionChange(completed) }, [completed, onCompletionChange])
  useEffect(() => {
    const media = window.matchMedia('(max-width: 620px)')
    const update = () => setMobileKeyboard(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  function cellOrder(cell) {
    return cell.startsWith('grid-') ? gridCells : cell.startsWith('key-') ? keyCells : verseCells
  }

  function focusCell(cell) {
    inputRefs.current[cell]?.focus()
  }

  function moveFocus(cell, distance) {
    const order = cellOrder(cell)
    const next = order[order.indexOf(cell) + distance]
    if (next) focusCell(next)
  }

  function cellValue(cell) {
    const parts = cell.split('-')
    return parts[0] === 'verse' ? verse[`${parts[1]}-${parts[2]}`] : key[parts[0] === 'key' ? Number(parts[1]) : puzzle.grid[Number(parts[1])][Number(parts[2])]]
  }

  function enterCell(cell, value) {
    if (!cell || completed || preview) return
    const parts = cell.split('-')
    const letter = value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1)
    if (parts[0] === 'verse') {
      setVerseLetter(Number(parts[1]), Number(parts[2]), letter)
    } else {
      const number = parts[0] === 'key' ? Number(parts[1]) : puzzle.grid[Number(parts[1])][Number(parts[2])]
      if (lockedNumbers.has(number)) return
      setLetter(number, letter)
    }
    if (letter && parts[0] !== 'grid') moveFocus(cell, 1)
  }

  function deleteCell(cell) {
    if (!cell || completed || preview) return
    if (cellValue(cell)) {
      enterCell(cell, '')
    } else {
      const order = cellOrder(cell)
      const previous = order[order.indexOf(cell) - 1]
      if (previous) {
        enterCell(previous, '')
        focusCell(previous)
      }
    }
  }

  function handleCellKey(event, cell) {
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault()
      deleteCell(cell)
    } else if (/^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      enterCell(cell, event.key)
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      const columns = cell.startsWith('grid-') ? puzzle.grid[0].length : cell.startsWith('key-') ? (mobileKeyboard ? 7 : 13) : puzzle.versePattern[0].length
      moveFocus(cell, { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key])
    }
  }

  function renderInput(cell, label, value) {
    return <input ref={element => { inputRefs.current[cell] = element }} aria-label={label} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} inputMode={mobileKeyboard ? 'none' : 'text'} readOnly disabled={completed || preview} maxLength="1" value={value || ''} onFocus={() => { setFocusedCell(cell); setKeyboardDismissed(false) }} onClick={() => { setFocusedCell(cell); setKeyboardDismissed(false) }} onContextMenu={event => event.preventDefault()} onKeyDown={event => handleCellKey(event, cell)} />
  }

  function setLetter(number, value) {
    if (completed || preview || lockedNumbers.has(number)) return
    const letter = value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1)
    setKey(previous => ({ ...previous, [number]: letter }))
    setFeedback([])
  }

  function setVerseLetter(row, column, value) {
    if (completed || preview) return
    const letter = value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1)
    setVerse(previous => ({ ...previous, [`${row}-${column}`]: letter }))
    setFeedback([])
  }

  function revealHint(index) {
    if (completed || revealed.includes(index)) return
    const letter = hintLetters[index]
    if (!letter) {
      setFeedback([{ message: 'Could not reveal a hint. Please try again.' }])
      return
    }
    setKey(previous => ({ ...previous, [puzzle.hints[index]]: letter }))
    setRevealed(previous => [...previous, index].sort((a, b) => a - b))
    setFeedback([])
  }

  async function checkAnswers() {
    if (busy || completed || preview) return
    setBusy(true)
    setFeedback([])
    const rows = puzzle.versePattern.map((row, rowIndex) => [...row].map((cell, column) => cell === '#' ? '#' : verse[`${rowIndex}-${column}`] || '.').join(''))
    try {
      const response = await fetch(puzzle.appearanceDate ? `/api/weekly/${puzzle.appearanceDate}/check` : `/api/puzzles/${puzzle.puzzleId}/check`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: Array.from({ length: 26 }, (_, index) => key[index + 1] || '.'), rows }),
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

  function retry() {
    setKey({}); setVerse({}); setRevealed([]); setCompleted(false); setFeedback([]); setCompletionPrompt(null); setFocusedCell(null); setKeyboardDismissed(false)
  }

  if (!Array.isArray(puzzle.grid) || !Array.isArray(puzzle.grid[0])
      || !Array.isArray(puzzle.hints) || !Array.isArray(puzzle.versePattern)) {
    return <section className="codeword-page" role="alert">This codeword could not be loaded. Please refresh the page.</section>
  }

  return <section className="codeword-page">
    <p>{preview ? 'Reveal the three hint letters to preview this codeword.' : 'Each number stands for one letter. Enter a letter in any numbered square to fill every matching square. Transfer the letters to the mystery verse yourself.'}</p>
    <div className="codeword-grid-scroll"><div className="codeword-grid" style={{ '--columns': puzzle.grid[0].length }}>
      {puzzle.grid.flatMap((row, rowIndex) => row.map((number, column) => number === 0
        ? <span key={`${rowIndex}-${column}`} className="codeword-block" aria-hidden="true" />
        : <label key={`${rowIndex}-${column}`} className="codeword-cell"><span>{number}</span>{renderInput(`grid-${rowIndex}-${column}`, `Row ${rowIndex + 1}, column ${column + 1}, number ${number}`, key[number])}</label>))}
    </div></div>
    <div className="codeword-hints"><h2>Hint letters:</h2><div className="codeword-hint-badges">{puzzle.hints.map((number, index) => <button key={number} className={`codeword-hint-badge${revealed.includes(index) ? ' is-revealed' : ''}`} type="button" aria-label={revealed.includes(index) ? `Hint ${index + 1}: ${key[number]}` : `Reveal hint ${index + 1}`} title={revealed.includes(index) ? `Hint ${index + 1}: ${key[number]}` : `Reveal hint ${index + 1}`} disabled={busy || completed || revealed.includes(index)} onClick={() => revealHint(index)}>{revealed.includes(index) ? key[number] : '?'}</button>)}</div></div>
    <div className="codeword-key"><h2>Letter key</h2><div className="codeword-key-grid">{Array.from({ length: 26 }, (_, index) => <label key={index + 1} className="codeword-cell"><span>{index + 1}</span>{renderInput(`key-${index + 1}`, `Key number ${index + 1}`, key[index + 1])}</label>)}</div></div>
    <div className="codeword-verse"><h2>Mystery verse</h2><p>Copy the decoded letters into these boxes manually.</p><div className="codeword-grid-scroll"><div className="codeword-grid" style={{ '--columns': puzzle.versePattern[0].length }}>{puzzle.versePattern.flatMap((row, rowIndex) => [...row].map((cell, column) => cell === '#'
      ? <span key={`${rowIndex}-${column}`} className="codeword-block" aria-hidden="true" />
      : <label key={`${rowIndex}-${column}`} className="codeword-cell"><span>{verseNumbers[rowIndex]?.[column] ?? ''}</span>{renderInput(`verse-${rowIndex}-${column}`, `Mystery verse row ${rowIndex + 1}, column ${column + 1}${verseNumbers[rowIndex]?.[column] ? `, number ${verseNumbers[rowIndex][column]}` : ''}`, verse[`${rowIndex}-${column}`])}</label>))}</div></div></div>
    {!completed && !preview && mobileKeyboard && focusedCell && !keyboardDismissed && <div className="letter-keyboard codeword-keyboard" aria-label="Codeword keyboard">
      {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((row, index) => <div className="keyboard-row" key={row}>
        {[...row].map(letter => <button type="button" key={letter} onPointerDown={event => event.preventDefault()} onClick={() => enterCell(focusedCell, letter)}>{letter}</button>)}
        {index === 2 && <button className="keyboard-special" type="button" onPointerDown={event => event.preventDefault()} onClick={() => deleteCell(focusedCell)} aria-label="Delete letter">⌫</button>}
        {index === 2 && <button className="keyboard-special" type="button" onPointerDown={event => event.preventDefault()} onClick={() => setKeyboardDismissed(true)} aria-label="Hide keyboard">▾</button>}
      </div>)}
    </div>}
    {!preview && <PuzzleActions showProgress={!completed} storageWarning={storageWarning} account={account}>
      <div className="action-buttons">
        {completed
          ? <button className="primary-button retry-button" type="button" onClick={retry}>Retry</button>
          : <button className="primary-button" type="button" disabled={busy} onClick={checkAnswers}>{busy ? 'Checking…' : 'Check answers'}</button>}
      </div>
      {!completed && <div role="status">{feedback.map((item, index) => <p key={index}>{item.message}</p>)}</div>}
    </PuzzleActions>}
    {preview && feedback.map((item, index) => <p key={index} role="status">{item.message}</p>)}
    {sync.syncError && <p role="status">{sync.syncError}</p>}
    {sync.conflict && <ProgressConflict conflict={sync.conflict} sync={sync} />}
    {completionPrompt && <CompletionDialog puzzle={puzzle} count={completionPrompt.count} onClose={() => setCompletionPrompt(null)} like={like} />}
  </section>
}
