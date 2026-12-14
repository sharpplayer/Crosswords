import CompletionDialog from './CompletionDialog'
import { useEffect, useMemo, useRef, useState } from 'react'
import StoryClues from './StoryClues'
import StoryCharacters from './StoryCharacters'

function buildEntries(grid) {
  const across = []
  const down = []
  const numbers = {}
  const byCell = {}
  let number = 0
  for (let row = 0; row < grid.length; row += 1) {
    for (let column = 0; column < grid[row].length; column += 1) {
      if (grid[row][column] === '#') continue
      const startsAcross = (column === 0 || grid[row][column - 1] === '#') && grid[row][column + 1] === '.'
      const startsDown = (row === 0 || grid[row - 1][column] === '#') && grid[row + 1]?.[column] === '.'
      if (!startsAcross && !startsDown) continue
      number += 1
      numbers[`${row}-${column}`] = number
      for (const [starts, direction, list, deltaRow, deltaColumn] of [
        [startsAcross, 'across', across, 0, 1],
        [startsDown, 'down', down, 1, 0],
      ]) {
        if (!starts) continue
        const cells = []
        let nextRow = row
        let nextColumn = column
        while (grid[nextRow]?.[nextColumn] === '.') {
          const key = `${nextRow}-${nextColumn}`
          cells.push(key)
          byCell[key] ??= {}
          byCell[key][direction] = number
          nextRow += deltaRow
          nextColumn += deltaColumn
        }
        list.push({ number, direction, cells })
      }
    }
  }
  return { across, down, numbers, byCell }
}

function savedLetters(date) {
  try {
    return JSON.parse(localStorage.getItem(`crossword:weekly:${date}`) || '{}')
  } catch {
    return {}
  }
}

function savedCompletion(date) {
  try {
    return localStorage.getItem(`crossword:weekly:${date}:completed`) === 'true'
  } catch {
    return false
  }
}

export default function Crossword({ puzzle, onSignIn, onCompletionChange, like }) {
  const { grid, clues, access } = puzzle
  const appearanceDate = puzzle.appearanceDate || puzzle.puzzleId
  const isStory = puzzle.type === 'story'
  const [characterSlots, setCharacterSlots] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`crossword:weekly:${appearanceDate}:characters`) || '[]')
      const used = new Set()
      return Array.isArray(saved) ? saved.map((key) => {
        if (!puzzle.highlightedCells?.includes(key) || used.has(key)) return null
        used.add(key)
        return key
      }).slice(0, puzzle.highlightedCells?.length || 0) : []
    } catch { return [] }
  })
  const entries = useMemo(() => buildEntries(grid), [grid])
  const [letters, setLetters] = useState(() => savedLetters(appearanceDate))
  const [selection, setSelection] = useState(null)
  const [completed, setCompleted] = useState(() => savedCompletion(appearanceDate))

  useEffect(() => {
    onCompletionChange(completed)
  }, [completed, onCompletionChange])

  const [busy, setBusy] = useState(false)
  const [completionPrompt, setCompletionPrompt] = useState(null)
  const revision = useRef(0)
  const [check, setCheck] = useState('')
  const [feedback, setFeedback] = useState([])
  const [mobileKeyboard, setMobileKeyboard] = useState(() => window.matchMedia('(max-width: 620px)').matches)
  const [focusedCell, setFocusedCell] = useState(null)
  const [keyboardDismissed, setKeyboardDismissed] = useState(false)
  const inputRefs = useRef({})
  const cluesRef = useRef(null)
  const repeatedPressRef = useRef(false)

  function changeCharacters(slots) {
    setFeedback((current) => current.filter((item) => item.part !== 'characters'))
    revision.current += 1
    setCharacterSlots(slots)
    setCheck('')
    try { localStorage.setItem(`crossword:weekly:${appearanceDate}:characters`, JSON.stringify(slots)) } catch { /* Keep playing without storage. */ }
  }

  useEffect(() => {
    const media = window.matchMedia('(max-width: 620px)')
    const updateKeyboard = () => setMobileKeyboard(media.matches)
    media.addEventListener('change', updateKeyboard)
    return () => media.removeEventListener('change', updateKeyboard)
  }, [])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1000px)')
    const updateClues = () => {
      if (cluesRef.current) {
        cluesRef.current.open = !media.matches
      }
    }
    updateClues()
    media.addEventListener('change', updateClues)
    return () => media.removeEventListener('change', updateClues)
  }, [])

  useEffect(() => {
    localStorage.setItem(`crossword:weekly:${appearanceDate}`, JSON.stringify(letters))
  }, [appearanceDate, letters])

  useEffect(() => {
    try {
      localStorage.setItem(`crossword:weekly:${appearanceDate}:completed`, JSON.stringify(completed))
    } catch {
      // Completion still applies for the current session when storage is unavailable.
    }
  }, [appearanceDate, completed])

  function retryPuzzle() {
    setFeedback([])
    revision.current += 1
    setLetters({})
    changeCharacters([])
    setCompleted(false)
    setCheck('')
    setShareMessage('')
    setSelection(null)
    setFocusedCell(null)
    setKeyboardDismissed(false)
    repeatedPressRef.current = false
  }

  const active = selection && entries[selection.direction].find((entry) => entry.number === selection.number)

  function focusCell(key) {
    inputRefs.current[key]?.focus()
  }

  function chooseCell(key, toggle = false) {
    const options = entries.byCell[key]
    if (!options) return
    const startingNumber = entries.numbers[key]
    const startingDirections = ['across', 'down'].filter((direction) => options[direction] === startingNumber)
    const availableDirections = ['across', 'down'].filter((direction) => options[direction] != null)
    let direction = selection?.direction
    if (availableDirections.length === 1) {
      direction = availableDirections[0]
    } else if (toggle && selection?.number === options[direction]) {
      direction = direction === 'across' ? 'down' : 'across'
    } else if (startingDirections.length === 1) {
      direction = startingDirections[0]
    } else if (!options[direction]) {
      direction = options.across ? 'across' : 'down'
    }
    setSelection({ direction, number: options[direction] })
  }

  function chooseEntry(entry) {
    setSelection({ direction: entry.direction, number: entry.number })
    focusCell(entry.cells[0])
  }

  function enterLetter(key, value) {
    if (completed) return
    setFeedback([])
    revision.current += 1
    const letter = value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1)
    setLetters((current) => ({ ...current, [key]: letter }))
    setCheck('')
    if (letter && active) {
      const index = active.cells.indexOf(key)
      if (index >= 0 && index < active.cells.length - 1) focusCell(active.cells[index + 1])
    }
  }

  function deleteLetter(key = focusedCell) {
    if (completed || !key) return
    setFeedback([])
    revision.current += 1
    const index = active?.cells.indexOf(key) ?? -1
    if (letters[key]) {
      setLetters((current) => ({ ...current, [key]: '' }))
      setCheck('')
      return
    }
    if (index > 0) {
      const previous = active.cells[index - 1]
      setLetters((current) => ({ ...current, [previous]: '' }))
      setCheck('')
      focusCell(previous)
    }
  }

  function handleKey(event, key, row, column) {
    if (event.key === 'Backspace') {
      event.preventDefault()
      deleteLetter(key)
      return
    }
    if (/^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      enterLetter(key, event.key)
      return
    }
    const steps = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
    if (steps[event.key]) {
      event.preventDefault()
      const [dr, dc] = steps[event.key]
      let nextRow = row + dr
      let nextColumn = column + dc
      while (grid[nextRow]?.[nextColumn] === '#') {
        nextRow += dr
        nextColumn += dc
      }
      if (grid[nextRow]?.[nextColumn] === '.') focusCell(`${nextRow}-${nextColumn}`)
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      chooseCell(key, true)
    }
  }

  async function checkAnswers() {
    if (completed || busy) return
    const checkedRevision = revision.current
    setBusy(true)
    const rows = grid.map((row, rowIndex) => [...row].map((cell, column) =>
      cell === '#' ? '#' : letters[`${rowIndex}-${column}`] || '.'
    ).join(''))
    try {
      const response = await fetch(puzzle.appearanceDate ? `/api/weekly/${puzzle.appearanceDate}/check` : `/api/puzzles/${puzzle.puzzleId}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows, ...(isStory ? { answers: puzzle.characterLengths.map((length, word) => {
          const start = puzzle.characterLengths.slice(0, word).reduce((sum, size) => sum + size, 0)
          return Array.from({ length }, (_, index) => letters[characterSlots[start + index]] || '.').join('')
        }) } : {}) }),
      })
      if (!response.ok) throw new Error('Check failed')
      const result = await response.json()
      if (revision.current !== checkedRevision) return
      setFeedback(result.feedback || [])
      if (result.complete && result.correct) {
        setCompletionPrompt({ count: result.completionCount })
        setCompleted(true)
        setFocusedCell(null)
      }
      setCheck(result.correct ? `Well done — you completed the ${isStory ? 'story crossword' : 'crossword'}!` : '')
    } catch {
      if (revision.current === checkedRevision) {
        setCheck('Could not check answers. Please try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="play-area" aria-labelledby="puzzle-title">
      <div className="puzzle-intro">
      <div className="puzzle-intro-text">
      <div className="play-heading">
        <div>
          <p className="eyebrow">{isStory ? 'Story Crossword' : 'Crossword'}{puzzle.appearanceDate && ` · ${puzzle.appearanceDate}`}</p>
          <h1 id="puzzle-title" className="visually-hidden">{puzzle.title}</h1>
        </div>
      </div>
      {puzzle.note?.trim() && <p className="puzzle-note">{puzzle.note}</p>}
      </div>
      </div>
      {access === 'PREVIEW' && (
        <div className="archive-notice">
          <h2>Some clues are now for subscribers</h2>
          <p>This puzzle’s four-week free period has ended. Play the latest weekly puzzle, or register now for member access when subscriptions launch.</p>
          <div>
            <a className="primary-button" href="/">Play the latest weekly</a>
            <button className="share-button" type="button" onClick={onSignIn}>Log in / register</button>
          </div>
        </div>
      )}
      <div className="puzzle-layout">
        <div className="grid-panel">
          <div className="play-grid" role="grid" aria-label="Crossword grid" style={{ '--columns': grid[0].length }}>
            {grid.map((row, rowIndex) => [...row].map((cell, column) => {
              const key = `${rowIndex}-${column}`
              if (cell === '#') return <span className="play-cell blocked" key={key} aria-hidden="true" />
              const highlighted = active?.cells.includes(key)
              return (
                <label className={`play-cell${highlighted ? ' active' : ''}${puzzle.highlightedCells?.includes(key) ? ' story-highlight' : ''}${feedback.some((item) => item.part === 'grid' && item.targets.includes(key)) ? ' check-error' : ''}`} key={key}>
                  {entries.numbers[key] && <span className="cell-number">{entries.numbers[key]}</span>}
                  <input
                    aria-invalid={feedback.some((item) => item.part === 'grid' && item.targets.includes(key)) || undefined}
                    ref={(element) => { inputRefs.current[key] = element }}
                    aria-label={`Row ${rowIndex + 1}, column ${column + 1}${entries.numbers[key] ? `, number ${entries.numbers[key]}` : ''}`}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode={mobileKeyboard ? 'none' : 'text'}
                    readOnly
                    disabled={completed}
                    maxLength={1}
                    value={letters[key] || ''}
                    onFocus={() => {
                      setFocusedCell(key)
                      setKeyboardDismissed(false)
                      if (!active?.cells.includes(key)) chooseCell(key)
                    }}
                    onPointerDown={(event) => {
                      repeatedPressRef.current = document.activeElement === event.currentTarget
                    }}
                    onClick={() => {
                      setKeyboardDismissed(false)
                      chooseCell(key, repeatedPressRef.current)
                      repeatedPressRef.current = false
                    }}
                    onContextMenu={(event) => event.preventDefault()}
                    onKeyDown={(event) => handleKey(event, key, rowIndex, column)}
                  />
                </label>
              )
            }))}
          </div>
          <div className="selected-clue" aria-live="polite">
            {active ? (
              <><strong>{active.number} {active.direction === 'across' ? 'Across' : 'Down'}</strong>{isStory && access !== 'PREVIEW'
                ? <StoryClues sentences={puzzle.story.filter((sentence) => sentence.includes(`(${active.number}${active.direction === 'across' ? 'A' : 'D'})`))} entries={entries} letters={letters} active={active} chooseEntry={chooseEntry} />
                : <span>{clues[active.direction][active.number] ?? 'Clue available with a subscription'}</span>}</>
            ) : <span className="puzzle-note">Select a square to see its clue. Your entries are saved on this device.</span>}
          </div>
          {isStory && <StoryCharacters puzzle={puzzle} letters={letters} slots={characterSlots} onChange={(slots) => { changeCharacters(slots); setKeyboardDismissed(true) }} completed={completed} />}
          {!completed && mobileKeyboard && focusedCell && !keyboardDismissed && (
            <div className="letter-keyboard" aria-label="Crossword keyboard">
              {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((row, index) => (
                <div className="keyboard-row" key={row}>
                  {index === 2 && <button className="keyboard-special" type="button" disabled={!entries.byCell[focusedCell]?.across || !entries.byCell[focusedCell]?.down} onPointerDown={(event) => event.preventDefault()} onClick={() => chooseCell(focusedCell, true)} aria-label="Switch between Across and Down">↔</button>}
                  {[...row].map((letter) => <button type="button" key={letter} onPointerDown={(event) => event.preventDefault()} onClick={() => enterLetter(focusedCell, letter)}>{letter}</button>)}
                  {index === 2 && <button className="keyboard-special" type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => deleteLetter()} aria-label="Delete letter">⌫</button>}
                  {index === 2 && <button className="keyboard-special" type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => setKeyboardDismissed(true)} aria-label="Hide keyboard">▾</button>}
                </div>
              ))}
            </div>
          )}
        </div>
        <details className="all-clues" ref={cluesRef} open>
          <summary>{isStory ? 'The story' : 'All clues'}</summary>
          {isStory && access !== 'PREVIEW' ? <StoryClues sentences={puzzle.story} entries={entries} letters={letters} active={active} chooseEntry={chooseEntry} /> : <>
          {clues.note?.trim() && <p className="clues-note">{clues.note}</p>}
          <div className="clue-columns">
          {['across', 'down'].map((direction) => (
            <div className="clue-list" key={direction}>
              <h2>{direction === 'across' ? 'Across' : 'Down'}</h2>
              {entries[direction].map((entry) => (
                <button
                  className={`${selection?.direction === direction && selection.number === entry.number ? 'selected' : ''}${clues[direction][entry.number] == null ? ' locked-clue' : ''}`}
                  type="button"
                  key={entry.number}
                  disabled={clues[direction][entry.number] == null}
                  onClick={() => chooseEntry(entry)}
                >
                  <strong>{entry.number}.</strong> {clues[direction][entry.number] ?? 'Clue available with a subscription'}
                </button>
              ))}
            </div>
          ))}
          </div>
          </>}
        </details>
        <div className="puzzle-actions">
          <div className="action-buttons">
            {completed
              ? <button className="primary-button" type="button" onClick={retryPuzzle}>Retry</button>
              : access !== 'PREVIEW' && <button className="primary-button" type="button" disabled={busy} onClick={checkAnswers}>{busy ? 'Checking…' : 'Check answers'}</button>}
          </div>
          {check && <p role="status">{check}</p>}
          {!completed && <div role="status">{feedback.map((item) => <p key={item.part}>{item.message}</p>)}</div>}
        </div>
      </div>
    {completionPrompt && <CompletionDialog like={like} puzzle={puzzle} count={completionPrompt.count} onClose={() => setCompletionPrompt(null)} />}
    </section>
  )
}
