import { useEffect, useMemo, useRef, useState } from 'react'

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

export default function Crossword({ puzzle, onSignIn }) {
  const { grid, clues, appearanceDate, access } = puzzle
  const entries = useMemo(() => buildEntries(grid), [grid])
  const [letters, setLetters] = useState(() => savedLetters(appearanceDate))
  const [selection, setSelection] = useState(null)
  const [check, setCheck] = useState('')
  const [shareMessage, setShareMessage] = useState('')
  const [mobileKeyboard, setMobileKeyboard] = useState(() => window.matchMedia('(max-width: 620px)').matches)
  const [focusedCell, setFocusedCell] = useState(null)
  const [keyboardDismissed, setKeyboardDismissed] = useState(false)
  const inputRefs = useRef({})
  const cluesRef = useRef(null)
  const repeatedPressRef = useRef(false)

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
    const letter = value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1)
    setLetters((current) => ({ ...current, [key]: letter }))
    setCheck('')
    if (letter && active) {
      const index = active.cells.indexOf(key)
      if (index >= 0 && index < active.cells.length - 1) focusCell(active.cells[index + 1])
    }
  }

  function deleteLetter(key = focusedCell) {
    if (!key) return
    const index = active?.cells.indexOf(key) ?? -1
    const previous = index > 0 ? active.cells[index - 1] : key
    const clearKey = !letters[key] ? previous : key
    setLetters((current) => ({ ...current, [clearKey]: '' }))
    setCheck('')
    focusCell(previous)
  }

  function handleKey(event, key, row, column) {
    if (event.key === 'Backspace') {
      event.preventDefault()
      deleteLetter(key)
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
    const rows = grid.map((row, rowIndex) => [...row].map((cell, column) =>
      cell === '#' ? '#' : letters[`${rowIndex}-${column}`] || '.'
    ).join(''))
    try {
      const response = await fetch(`/api/weekly/${appearanceDate}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      })
      if (!response.ok) throw new Error('Check failed')
      const result = await response.json()
      setCheck(!result.complete ? 'Fill every square before checking.' : result.correct
        ? 'Well done — you completed the crossword!' : 'Some letters need another look.')
    } catch {
      setCheck('Could not check answers. Please try again.')
    }
  }

  async function sharePuzzle() {
    const url = `${window.location.origin}/weekly/${appearanceDate}`
    try {
      if (navigator.share) {
        await navigator.share({ title: puzzle.title, text: 'Try this week’s crossword', url })
      } else {
        await navigator.clipboard.writeText(url)
        setShareMessage('Puzzle link copied.')
      }
    } catch {
      setShareMessage('Share cancelled or unavailable.')
    }
  }

  return (
    <section className="play-area" aria-labelledby="puzzle-title">
      <div className="play-heading">
        <div>
          <p className="eyebrow">Weekly crossword · {appearanceDate}</p>
          <h1 id="puzzle-title" className="visually-hidden">{puzzle.title}</h1>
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
                <label className={`play-cell${highlighted ? ' active' : ''}`} key={key}>
                  {entries.numbers[key] && <span className="cell-number">{entries.numbers[key]}</span>}
                  <input
                    ref={(element) => { inputRefs.current[key] = element }}
                    aria-label={`Row ${rowIndex + 1}, column ${column + 1}${entries.numbers[key] ? `, number ${entries.numbers[key]}` : ''}`}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode={mobileKeyboard ? 'none' : 'text'}
                    maxLength={1}
                    value={letters[key] || ''}
                    onFocus={(event) => {
                      event.target.select()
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
                    onChange={(event) => enterLetter(key, event.target.value)}
                    onKeyDown={(event) => handleKey(event, key, rowIndex, column)}
                  />
                </label>
              )
            }))}
          </div>
          <div className="selected-clue" aria-live="polite">
            {active ? (
              <><strong>{active.number} {active.direction === 'across' ? 'Across' : 'Down'}</strong><span>{clues[active.direction][active.number] ?? 'Clue available with a subscription'}</span></>
            ) : <span>Select a square to see its clue. Your entries are saved on this device.</span>}
          </div>
          {mobileKeyboard && focusedCell && !keyboardDismissed && (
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
          <summary>All clues</summary>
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
        </details>
        <div className="puzzle-actions">
          <div className="action-buttons">
            {access !== 'PREVIEW' && <button className="primary-button" type="button" onClick={checkAnswers}>Check answers</button>}
            <button className="share-button" type="button" onClick={sharePuzzle}>Share puzzle</button>
          </div>
          {check && <p role="status">{check}</p>}
          {shareMessage && <p role="status">{shareMessage}</p>}
        </div>
      </div>
    </section>
  )
}
