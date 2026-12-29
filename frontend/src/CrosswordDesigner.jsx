import { indexBank } from './rareWords'
import { useEffect, useMemo, useRef, useState } from 'react'
import { buildEntries } from './Crossword'
import { scoringTemplates, scoreLabel, scoreClass, unfinishedEntries, cellScores, topLetters, wordSelection, groupedCounts, topCombinations } from './wordScoring'
import { standardizeBracketedReferences } from './bibleReferences'

import { codewordFields, createAlphabet, missingLetters } from './codewordDesign'

import { clueCitation } from './VersePreview'
import { jigsawFields, jigsawRows, jigsawSizes } from './jigsawDesign'

const puzzleTypes = { crossword: 'Crossword', codeword: 'Codeword', jigsaw: 'Jigsaw' }
const translationStorageKey = 'crossword:designer:translations'
const versionOptions = ['NONE', 'NIV', 'NKJV', 'KJV', 'ESV', 'AV']
const versionCodePattern = /^[A-Z0-9]{2,20}$/

// Bible Gateway numbers its books from 1 (Genesis) to 73 (Revelation),
// with seven deuterocanonical books interleaved.
const gatewayLastBook = 73
const gatewayExcludedBooks = new Set([17, 18, 20, 21, 27, 28, 32])
const gatewayStartBooks = Array.from({ length: gatewayLastBook }, (_, index) => index + 1)
  .filter(book => !gatewayExcludedBooks.has(book))

function setRandomGatewayStart(event) {
  const link = event.currentTarget
  const url = new URL(link.href)
  const startBook = gatewayStartBooks[Math.floor(Math.random() * gatewayStartBooks.length)]
  url.searchParams.set('begin', startBook)
  url.searchParams.set('end', gatewayLastBook)
  link.href = url.href
}

function loadAddedTranslations() {
  try {
    const versions = JSON.parse(localStorage.getItem(translationStorageKey))
    if (Array.isArray(versions)) {
      return versions.filter(version => typeof version === 'string' && versionCodePattern.test(version))
    }
  } catch { /* Built-in translations are still available. */ }
  return []
}

const sizes = {
  crossword: { width: 13, height: 13 },
  codeword: { width: 15, height: 21 },
  jigsaw: { width: 15, height: 21 }
}

function freshDraft(type) {
  const { width, height } = sizes[type]
  return { ...(type === 'codeword' ? { alphabet: createAlphabet(), verse: '' } : {}), id: crypto.randomUUID(), title: '', note: '', width, height,
    solution: Array(height).fill('.'.repeat(width)), symmetry: 'none', clues: { across: {}, down: {} } }
}

function symmetricCells(row, column, height, width, mode) {
  const cells = new Set([`${row}-${column}`])
  if (mode === 'vertical-horizontal' || mode === 'eight-way') {
    for (const r of [row, height - 1 - row]) {
      for (const c of [column, width - 1 - column]) cells.add(`${r}-${c}`)
    }
  }
  if (mode === '180' || mode === '90' || mode === 'eight-way') {
    cells.add(`${height - 1 - row}-${width - 1 - column}`)
  }
  if (mode === '90' || mode === 'eight-way') {
    cells.add(`${column}-${width - 1 - row}`)
    cells.add(`${height - 1 - column}-${row}`)
  }
  if (mode === 'eight-way') {
    cells.add(`${column}-${row}`)
    cells.add(`${height - 1 - column}-${width - 1 - row}`)
  }
  return [...cells]
}

function loadDraft(storageKey, type) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (saved && Number.isInteger(saved.width) && Number.isInteger(saved.height) &&
      (type !== 'jigsaw' || [saved.width, saved.height].every(size => jigsawSizes.includes(size))) &&
      saved.width >= 2 && saved.width <= 50 && saved.height >= 2 && saved.height <= 50 &&
      Array.isArray(saved.solution) && saved.solution.length === saved.height &&
      saved.solution.every(row => typeof row === 'string' && row.length === saved.width && /^[A-Z.#]+$/.test(row))) {
      return saved
    }
  } catch { /* Start a new draft if browser storage is unavailable or malformed. */ }
  return freshDraft(type)
}

function loadView(viewStorageKey) {
  try {
    const view = JSON.parse(localStorage.getItem(viewStorageKey))
    if (view && typeof view === 'object') return {
      selected: ['across', 'down'].includes(view.selected?.direction) && Number.isInteger(view.selected?.number) ? view.selected : null,
      focusedCell: typeof view.focusedCell === 'string' ? view.focusedCell : null,
      scrollY: view.scrollY,
    }
  } catch { /* The designer still works without browser storage. */ }
  return {}
}

export default function CrosswordDesigner({ account }) {
  if (!account?.admin) {
    return <main className="designer-page"><h1>Puzzle designer</h1><p>Admin access is required.</p></main>
  }
  const type = new URLSearchParams(window.location.search).get('type')
  if (Object.hasOwn(puzzleTypes, type)) return <GridDesigner type={type} />

  return <PuzzlePicker />
}

function hasDraftChanges(draft, type) {
  const defaults = sizes[type]
  return Boolean(draft && (draft.verse || draft.title.trim() || draft.note.trim() ||
    draft.width !== defaults.width || draft.height !== defaults.height ||
    (draft.symmetry && draft.symmetry !== 'none') || draft.solution.some(row => /[A-Z#]/.test(row)) ||
    Object.values(draft.clues.across || {}).some(Boolean) || Object.values(draft.clues.down || {}).some(Boolean)))
}

function PuzzlePicker() {
  const [type, setType] = useState('')
  const [error, setError] = useState('')
  const storageKey = `${type}:designer:draft`
  const draft = useMemo(() => type && loadDraft(storageKey, type), [type, storageKey])
  const hasDraft = hasDraftChanges(draft, type)

  function startPuzzle() {
    const current = loadDraft(storageKey, type)
    if (hasDraftChanges(current, type) && !window.confirm(`Start a new ${type}? This will replace the current ${type} draft in this browser.`)) return
    try {
      localStorage.removeItem(`${type}:designer:view`)
      localStorage.removeItem(storageKey)
    } catch {
      setError('Browser storage is unavailable. Unable to reset the draft.')
      return
    }
    window.location.assign(`/design?type=${type}`)
  }

  return <main className="designer-page">
    <h1>Design a puzzle</h1>
    <div className="designer-settings">
      <label>Puzzle type
        <select value={type} onChange={event => { setType(event.target.value); setError('') }}>
          <option value="">Choose a puzzle type</option>
          {Object.entries(puzzleTypes).map(([value, name]) =>
            <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
    </div>
    {type && <div className="designer-actions">
      <button className="primary-button" type="button" onClick={startPuzzle}>Start new {type}</button>
      {hasDraft && <button className="designer-secondary-button" type="button"
        onClick={() => window.location.assign(`/design?type=${type}`)}>Resume draft</button>}
    </div>}
    {error && <p role="alert">{error}</p>}
  </main>
}

function LetterTool({ solution, entries, cell, selection, loadBank, onPick, children }) {
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const [row, column] = cell?.split('-') ?? []
  const cells = selection?.cells || [cell]
  const multiple = cells.length > 1
  const main = selection?.direction || 'across'
  const cross = main === 'across' ? 'down' : 'across'
  const lookups = [
    { direction: main, key: cells[0], label: main },
    ...cells.map((key, index) => ({ direction: cross, key, index, label: multiple ? `${cross} ${index + 1}` : cross }))
  ].filter(({ direction, key }) => entries.byCell[key]?.[direction] != null)
  const directions = lookups.map(item => item.label)
  const action = multiple ? 'Find top 10 combinations' : 'Find top 5 letters'
  const enabled = solution[row]?.[column] === '.' && directions.length > 0

  async function suggest() {
    setBusy(true)
    setResult(multiple ? 'Checking combinations...' : 'Checking A-Z...')
    try {
      const bank = cells.length > 2 ? await loadBank() : null
      const counts = await Promise.all(lookups.map(async ({ direction, key: target }) => {
        const entry = entries[direction].find(item => item.number === entries.byCell[target][direction])
        const pattern = entry.cells.map(key => {
          const [r, c] = key.split('-')
          return cells.includes(key) ? '*' : solution[r][c]
        }).join('')
        if (bank) return groupedCounts(pattern, bank)
        const endpoint = multiple && direction === main ? 'pair-counts' : 'letter-counts'
        const response = await fetch(`/api/designer/words/${endpoint}?pattern=${pattern}`)
        if (!response.ok) throw new Error('Letter lookup failed')
        return response.json()
      }))
      const crossings = []
      lookups.forEach(({ index }, i) => {
        if (index != null) crossings[index] = counts[i]
      })
      const best = multiple
        ? topCombinations(counts[0], ...crossings)
        : topLetters(counts)
      if (!best.length) {
        setResult(multiple ? 'No combination fits all available directions.' : 'No letter fits all available directions.')
        return
      }
      setResult(best)
    } catch {
      setResult('Could not check letters. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div>
    <div className="designer-tool-row">
      {children}
      <button type="button" className="designer-icon-button" disabled={!enabled || busy} onClick={suggest}
        aria-label={action} title={action}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 20 10 4l7 16M6 14h8M19 3v6m-3-3h6" />
        </svg>
      </button>
    </div>
    <div role="status">
      {Array.isArray(result) ? <ol>
        {result.map(({ letter, factors, score }) => <li key={letter}>
          <button type="button" className="designer-letter-result" title={`Fill with ${letter}`}
            onClick={() => onPick(cells, letter)}>
            <strong>{letter}</strong> — {directions.map((direction, i) => `${factors[i]} ${direction}`).join(' × ')}
            {directions.length > 1 && ` = ${score}`}
          </button>
        </li>)}
      </ol> : result || (enabled ? action : 'Select an empty square')}
    </div>
  </div>
}

function GridDesigner({ type }) {
  const codeword = type === 'codeword'
  const jigsaw = type === 'jigsaw'
  const name = puzzleTypes[type]
  const storageKey = `${type}:designer:draft`
  const viewStorageKey = `${type}:designer:view`
  const [initialView] = useState(() => loadView(viewStorageKey))
  const [draft, setDraft] = useState(() => loadDraft(storageKey, type))
  const missing = codeword && missingLetters(draft.solution)
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState(false)
  const [selected, setSelected] = useState(initialView.selected || null)
  const [focusedCell, setFocusedCell] = useState(initialView.focusedCell || null)
  const [keyboardDismissed, setKeyboardDismissed] = useState(false)
  const [matches, setMatches] = useState(null)
  const [searching, setSearching] = useState(false)
  const [wordDetails, setWordDetails] = useState(null)
  const [addedTranslations, setAddedTranslations] = useState(loadAddedTranslations)
  const [newVersion, setNewVersion] = useState('')
  const [savingVersions, setSavingVersions] = useState(false)
  const [gatewayVersion, setGatewayVersion] = useState('NIV')
  const cellRefs = useRef({})
  const repeatedPressRef = useRef(false)
  const suppressClick = useRef(false)
  const dragStart = useRef(null)
  const toolsRef = useRef(null)
  const [picks, setPicks] = useState([])
  const [tapMode, setTapMode] = useState(false)
  const [pickError, setPickError] = useState('')
  const bankCache = useRef(null)
  const searchController = useRef(null)
  const scoreHeaders = useRef(null)
  const grid = useMemo(() => draft.solution.map(row => row.replace(/[A-Z]/g, '.')), [draft.solution])
  const entries = useMemo(() => buildEntries(grid), [grid])
  const unfinished = useMemo(() => unfinishedEntries(draft.solution, entries), [draft.solution, entries])
  const [counts, setCounts] = useState({})
  const scores = useMemo(() => cellScores(unfinished, counts), [unfinished, counts])

  useEffect(() => {
    const patterns = [...new Set(unfinished.map(entry => entry.pattern))]
    const missing = patterns.filter(pattern => counts[pattern] == null)
    if (!missing.length) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const next = Object.fromEntries(patterns.map(pattern => [pattern, counts[pattern]]))
      try {
        for (let i = 0; i < missing.length; i += 50) {
          const batch = missing.slice(i, i + 50).join(',')
          const response = await fetch(`/api/designer/words/counts?patterns=${batch}`, { signal: controller.signal })
          if (!response.ok) return
          Object.assign(next, await response.json())
        }
        if (!controller.signal.aborted) setCounts(next)
      } catch { /* Leave unknown patterns uncoloured when offline. */ }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [unfinished, counts])
  useEffect(() => { setPicks([]) }, [draft.solution])
  const selection = wordSelection(draft.solution, entries, picks)
  const active = selected && entries[selected.direction].find(entry => entry.number === selected.number)
  const rows = jigsaw ? jigsawRows(draft.solution) : []
  const row = rows.find(item => item.number === Number(focusedCell?.split('-')[0]) + 1)
  const rowText = draft.clues.across[row?.number] || ''
  const clueText = active ? draft.clues[active.direction]?.[active.number] || '' : ''
  useEffect(() => {
    try {
      localStorage.setItem(viewStorageKey, JSON.stringify({ selected, focusedCell, scrollY: window.scrollY }))
    } catch { /* The view remains usable if storage is unavailable. */ }
  }, [selected, focusedCell])

  useEffect(() => {
    if (Number.isFinite(initialView.scrollY) && initialView.scrollY >= 0) {
      const frame = requestAnimationFrame(() => window.scrollTo(0, initialView.scrollY))
      return () => cancelAnimationFrame(frame)
    }
  }, [initialView])

  useEffect(() => {
    const saveScroll = () => {
      try {
        localStorage.setItem(viewStorageKey, JSON.stringify({ selected, focusedCell, scrollY: window.scrollY }))
      } catch { /* The view remains usable if storage is unavailable. */ }
    }
    window.addEventListener('pagehide', saveScroll)
    return () => window.removeEventListener('pagehide', saveScroll)
  }, [selected, focusedCell, viewStorageKey])

  async function loadBank() {
    if (!bankCache.current) {
      const response = await fetch('/api/designer/words/codeword-bank')
      if (!response.ok) throw new Error('Word bank unavailable')
      bankCache.current = indexBank(await response.json())
    }
    return bankCache.current
  }

  const trailingReference = clueText.match(/\([^()]*\)(?=\s*$)/)
  const pattern = active?.cells.map(key => {
    const [row, column] = key.split('-').map(Number)
    return draft.solution[row][column]
  }).join('')

  useEffect(() => {
    searchController.current?.abort()
    setMatches(null)
    setSearching(false)
    return () => searchController.current?.abort()
  }, [active, pattern])

  useEffect(() => {
    setWordDetails(null)
    if (!/^[A-Z]{2,30}$/.test(pattern || '')) return
    const controller = new AbortController()
    fetch(`/api/designer/words/${pattern}`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(details => {
        if (!details) return
        setWordDetails(details)
        setGatewayVersion(details.versions[0] || 'NONE')
      })
      .catch(() => {})
    return () => controller.abort()
  }, [pattern])

  function addTranslation(event) {
    event.preventDefault()
    const version = newVersion.trim().toUpperCase()
    if (!versionCodePattern.test(version)) {
      setMessage('Enter a version code of 2–20 letters or numbers.')
      return
    }
    if (versionOptions.includes(version) || addedTranslations.includes(version)) {
      setMessage('That translation is already in the dropdown.')
      return
    }

    const versions = [...addedTranslations, version]
    setAddedTranslations(versions)
    setNewVersion('')
    try {
      localStorage.setItem(translationStorageKey, JSON.stringify(versions))
      setMessage('Translation added to the dropdown.')
    } catch {
      setMessage('Translation added for this session. Browser storage is unavailable.')
    }
  }

  async function addWordVersion(selectedVersion) {
    if (!wordDetails || wordDetails.word !== pattern) return
    const version = selectedVersion.trim().toUpperCase()
    if (!versionCodePattern.test(version)) {
      setMessage('Enter a version code of 2–20 letters or numbers.')
      return
    }
    const versions = version === 'NONE' ? ['NONE']
      : [...new Set([...wordDetails.versions.filter(item => item !== 'NONE'), version])]
    if (versions.length > 10) {
      setMessage('A word can have up to 10 translations.')
      return
    }
    await persistVersions(versions)
  }

  async function persistVersions(versions) {
    setSavingVersions(true)
    try {
      const response = await fetch(`/api/designer/words/${pattern}/versions`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', [wordDetails.csrfHeader]: wordDetails.csrfToken },
        body: JSON.stringify(versions),
      })
      if (!response.ok) throw new Error('Could not save word versions.')
      const updated = await response.json()
      setWordDetails({ ...wordDetails, exists: true, versions: updated.versions })
      setGatewayVersion(updated.versions[0] || 'NONE')
      setMessage(wordDetails.exists ? 'Word versions saved.' : 'Word added to the bank.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setSavingVersions(false)
    }
  }

  async function searchWords() {
    if (!/^[A-Z.]{2,30}$/.test(pattern || '')) return
    searchController.current?.abort()
    const controller = new AbortController()
    searchController.current = controller
    setSearching(true)
    setMatches(null)
    try {
      const response = await fetch(`/api/designer/words?pattern=${encodeURIComponent(pattern)}`, { signal: controller.signal })
      if (!response.ok) throw new Error('Word search failed.')
      const results = await response.json()
      if (controller.signal.aborted) return
      scoreHeaders.current = {
        'Content-Type': 'application/json',
        [response.headers.get('X-CSRF-Header')]: response.headers.get('X-CSRF-Token'),
      }
      setMatches(results)
    } catch (error) {
      if (error.name !== 'AbortError') setMessage(error.message || 'Word search failed.')
    } finally {
      if (!controller.signal.aborted) setSearching(false)
    }
  }

  useEffect(() => {
    try {
      const serialized = JSON.stringify(draft)
      if (localStorage.getItem(storageKey) !== serialized) {
        localStorage.setItem(storageKey, serialized)
        localStorage.setItem(`${storageKey}:updatedAt`, new Date().toISOString())
      } else if (!localStorage.getItem(`${storageKey}:updatedAt`)) {
        localStorage.setItem(`${storageKey}:updatedAt`, new Date().toISOString())
      }
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [draft])

  function resize(dimension, value) {
    const size = Number(value)
    if (!Number.isInteger(size) || size < 2 || size > 50) return
    setDraft(current => {
      const width = dimension === 'width' ? size : current.width
      const height = dimension === 'height' ? size : current.height
      return { ...current, width, height, symmetry: width !== height && ['90', 'eight-way'].includes(current.symmetry) ? 'none' : current.symmetry,
        solution: Array.from({ length: height }, (_, row) => (current.solution[row] || '').padEnd(width, '.').slice(0, width)) }
    })
    setMessage('')
  }

  function editCell(row, column, letter) {
    setDraft(current => ({ ...current, solution: current.solution.map((line, index) =>
      index === row ? line.slice(0, column) + letter + line.slice(column + 1) : line) }))
    setMessage('')
  }

  function placeSuggestion(cells, letters) {
    cells.forEach((key, index) => {
      const [row, column] = key.split('-').map(Number)
      editCell(row, column, letters[index])
    })
    setTapMode(false)
    focusCell(focusedCell)
  }

  function toggleBlock(row, column) {
    const block = draft.solution[row][column] !== '#'
    const affected = symmetricCells(row, column, draft.height, draft.width, draft.symmetry || 'none')
    if (block && affected.some(key => {
      const [r, c] = key.split('-').map(Number)
      return /[A-Z]/.test(draft.solution[r][c])
    })) {
      setMessage('Remove the letters in the affected squares before adding blocks.')
      return
    }
    setDraft(current => {
      const rows = current.solution.map(line => [...line])
      for (const key of affected) {
        const [r, c] = key.split('-').map(Number)
        rows[r][c] = block ? '#' : '.'
      }
      return { ...current, solution: rows.map(line => line.join('')) }
    })
    setFocusedCell(null)
    setMessage('')
  }

  function toggleTapMode() {
    if (!tapMode) {
      setFocusedCell(null)
      setSelected(null)
    }
    setTapMode(!tapMode)
    setKeyboardDismissed(true)
    setPicks([])
    setPickError('')
    dragStart.current = null
  }

  function tapSquare(key) {
    const next = picks.includes(key) ? picks.filter(item => item !== key) : [...picks, key]
    const group = wordSelection(draft.solution, entries, next)
    if (next.length && !group) {
      setPickError('Choose empty squares in one across or down word.')
      return
    }
    setPickError('')
    setPicks(next)
    setFocusedCell(next.at(-1) || null)
    setSelected(group && { direction: group.direction, number: group.number })
  }

  function startSelection(event, key) {
    if (tapMode) return
    if (event.button !== 0 || !event.isPrimary) return
    suppressClick.current = false
    repeatedPressRef.current = document.activeElement === event.currentTarget
    const extend = event.shiftKey && focusedCell
    if (extend) event.preventDefault()
    dragStart.current = { key: extend || key, id: event.pointerId }
  }

  function finishSelection(event) {
    const start = dragStart.current
    dragStart.current = null
    if (!start || event.pointerId !== start.id) return
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-square]')
    const end = target?.dataset.square
    if (!end || start.key === end) return
    const selection = wordSelection(draft.solution, entries, [start.key, end])
    if (!selection) {
      setMessage('A+ needs two empty squares in the same across or down word.')
      return
    }
    suppressClick.current = true
    focusCell(end)
    setFocusedCell(end)
    setPicks(selection.cells)
    setSelected({ direction: selection.direction, number: selection.number })
    setMessage('')
    toolsRef.current.open = true
  }

  function chooseCell(key, toggle = false) {
    setPicks([])
    setTapMode(false)
    const options = entries.byCell[key]
    setFocusedCell(key)
    setKeyboardDismissed(false)
    if (!options) { setSelected(null); return }
    const directions = ['across', 'down'].filter(direction => options[direction] != null)
    const direction = directions.length === 1 ? directions[0]
      : toggle && selected?.direction === 'across' ? 'down'
        : toggle && selected?.direction === 'down' ? 'across'
          : directions.includes(selected?.direction) ? selected.direction : directions[0]
    setSelected({ direction, number: options[direction] })
  }

  function focusCell(key) { cellRefs.current[key]?.focus() }

  function typeLetter(key, letter) {
    if (!key || !/^[A-Z]$/.test(letter)) return
    const [row, column] = key.split('-').map(Number)
    editCell(row, column, letter)
    const cellEntry = active?.cells.includes(key) ? active : entries[selected?.direction]?.find(entry => entry.cells.includes(key))
    const next = cellEntry?.cells[cellEntry.cells.indexOf(key) + 1]
    if (next) focusCell(next)
  }

  function deleteLetter(key = focusedCell) {
    if (!key) return
    const [row, column] = key.split('-').map(Number)
    editCell(row, column, '.')
    if (active) {
      const previous = active.cells[active.cells.indexOf(key) - 1]
      if (previous) focusCell(previous)
    }
  }

  function clearWords() {
    if (!window.confirm('Clear all letters from the grid? The grid pattern and all other puzzle details will be kept.')) return
    setDraft(current => ({ ...current, solution: grid }))
    setSelected(null)
    setFocusedCell(null)
    setMessage('Cleared all letters. The grid pattern is unchanged.')
  }

  function clearSelectedWord() {
    if (!active) return
    const perpendicular = active.direction === 'across' ? 'down' : 'across'
    setDraft(current => {
      const rows = current.solution.map(row => [...row])
      for (const key of active.cells) {
        const crossingNumber = entries.byCell[key]?.[perpendicular]
        const crossing = entries[perpendicular].find(entry => entry.number === crossingNumber)
        const crossingComplete = crossing?.cells.every(cell => {
          const [row, column] = cell.split('-').map(Number)
          return /^[A-Z]$/.test(current.solution[row][column])
        })
        if (!crossingComplete) {
          const [row, column] = key.split('-').map(Number)
          rows[row][column] = '.'
        }
      }
      return { ...current, solution: rows.map(row => row.join('')) }
    })
    setMessage('Cleared the selected word, keeping crossings from completed answers.')
  }

  function handleCellKey(event, key, row, column) {
    if (/^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      typeLetter(key, event.key.toUpperCase())
      return
    }
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault()
      if (event.key === 'Backspace') deleteLetter(key)
      else editCell(row, column, '.')
      return
    }
    const steps = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
    if (steps[event.key]) {
      event.preventDefault()
      const [dr, dc] = steps[event.key]
      let r = row + dr
      let c = column + dc
      while (grid[r]?.[c] === '#') { r += dr; c += dc }
      if (grid[r]?.[c] === '.') focusCell(`${r}-${c}`)
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      chooseCell(key, true)
    }
  }

  function setClue(direction, number, value) {
    setDraft(current => ({ ...current, clues: { ...current.clues,
      [direction]: { ...current.clues[direction], [number]: value } } }))
    setMessage('')
  }

  function formatClueReference() {
    if (!trailingReference) return
    const [reference] = trailingReference
    const { text, unknown } = standardizeBracketedReferences(reference)
    if (unknown.length) {
      setMessage('Unrecognised Bible book: ' + unknown.join(', ') + '.')
      return
    }
    if (text !== reference) {
      const start = trailingReference.index
      setClue(active.direction, active.number, clueText.slice(0, start) + text + clueText.slice(start + reference.length))
    }
  }

  async function selectWord(item) {
    if (item.score) {
      placeWord(item.word)
      return
    }
    const { signal } = searchController.current
    const update = changes => {
      if (!signal.aborted) {
        setMatches(current => current?.map(match => match.word === item.word ? { ...match, ...changes } : match))
      }
    }
    update({ scoring: true, failed: false })
    try {
      const templates = scoringTemplates(draft.solution, entries, active, item.word)
      const response = await fetch('/api/designer/words/score', {
        method: 'POST', signal, headers: scoreHeaders.current, body: JSON.stringify(templates),
      })
      const score = response.headers.get('X-Word-Score')
      if (!response.ok || (templates.length && score === null)) throw new Error('Scoring failed')
      update({ scoring: false, scoreClass: scoreClass(score), score: scoreLabel(item.word, await response.json(), score) })
    } catch {
      update({ scoring: false, failed: true })
    }
  }

  function placeWord(word) {
    if (!active || word.length !== active.cells.length || [...pattern].some((letter, index) => letter !== '.' && letter !== word[index])) return
    setDraft(current => {
      const rows = current.solution.map(row => [...row])
      active.cells.forEach((key, index) => {
        const [row, column] = key.split('-').map(Number)
        rows[row][column] = word[index]
      })
      return { ...current, solution: rows.map(row => row.join('')) }
    })
  }

  function save() {
    const title = draft.title.trim()
    const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 160)
    if (!title || title.length > 240 || !slug) {
      setMessage('Enter a title of up to 240 characters using letters or numbers.')
      return
    }
    if (jigsaw) {
      const fields = jigsawFields(draft.solution, draft.clues.across)
      if (fields.error) {
        setMessage(fields.error)
        return
      }
      download({ id: draft.id, type, slug, title, note: draft.note.trim(), ...fields })
      return
    }
    if (codeword) {
      const fields = codewordFields(draft.solution, draft.verse, draft.alphabet)
      if (fields.error) {
        setMessage(fields.error)
        return
      }
      download({ id: draft.id, type, slug, title, note: draft.note.trim(), ...fields })
      return
    }
    const allEntries = [...entries.across, ...entries.down]
    if (!allEntries.length) {
      setMessage('Add at least one answer of two or more squares.')
      return
    }
    const missingClues = allEntries.filter(entry => !draft.clues[entry.direction]?.[entry.number]?.trim())
    if (missingClues.length) {
      setMessage(`Enter clues for: ${missingClues.map(entry => `${entry.number} ${entry.direction === 'across' ? 'Across' : 'Down'}`).join(', ')}.`)
      return
    }
    const standardizedClues = { across: {}, down: {} }
    for (const entry of allEntries) {
      const { text, unknown } = standardizeBracketedReferences(draft.clues[entry.direction][entry.number].trim())
      if (unknown.length) {
        setMessage(`Check the Bible book in ${entry.number} ${entry.direction}: ${unknown.join(', ')}.`)
        return
      }
      standardizedClues[entry.direction][entry.number] = text
    }
    const answers = new Map()
    for (const entry of allEntries) {
      const word = entry.cells.map(key => {
        const [row, column] = key.split('-').map(Number)
        return draft.solution[row][column]
      }).join('')
      if (word.includes('.')) continue
      const locations = answers.get(word) || []
      locations.push(`${entry.number} ${entry.direction === 'across' ? 'Across' : 'Down'}`)
      answers.set(word, locations)
    }
    const duplicates = [...answers].filter(([, locations]) => locations.length > 1)
    if (duplicates.length) {
      setMessage(`Repeated answers: ${duplicates.map(([word, locations]) => `${word} (${locations.join(', ')})`).join('; ')}.`)
      return
    }
    const incomplete = draft.solution.some(row => row.includes('.'))
    const definition = {
      id: draft.id, type: 'crossword', slug, title, note: draft.note.trim(),
      grid, ...(incomplete ? {} : { solution: draft.solution }),
      clues: standardizedClues
    }
    download(definition, incomplete)
  }

  function download(definition, incomplete = false) {
    const { slug } = definition
    const json = JSON.stringify(definition, null, 2) + '\n'
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${slug}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMessage(incomplete ? 'Draft JSON downloaded. Add all answer letters before publishing it.' : `${name} JSON downloaded. Put it in the private puzzle import folder to import it.`)
  }

  return <main className="designer-page">
    <p className="designer-caption">{name} designer{saved && ' · Draft saved in this browser'}</p>
    {!saved && <p role="alert">Browser storage is unavailable. Download the JSON to keep your work.</p>}
    <div className="designer-settings">
      <label>Title<input value={draft.title} maxLength={240} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} /></label>
      {['width', 'height'].map(dimension => <label key={dimension}>
        {dimension === 'width' ? 'Width' : 'Height'}
        {jigsaw ? <select value={draft[dimension]} onChange={event => resize(dimension, event.target.value)}>
          {jigsawSizes.map(size => <option key={size}>{size}</option>)}
        </select> : <input type="number" min="2" max="50" value={draft[dimension]} onChange={event => resize(dimension, event.target.value)} />}
      </label>)}
      <label>Instructions<input value={draft.note} onChange={event => setDraft(current => ({ ...current, note: event.target.value }))} /></label>
      <label>Block symmetry<select value={draft.symmetry || 'none'} onChange={event => setDraft(current => ({ ...current, symmetry: event.target.value }))}>
        <option value="none">None</option><option value="vertical-horizontal">Vertical + horizontal</option>
        <option value="180">180° rotation</option><option value="90" disabled={draft.width !== draft.height}>90° rotation</option>
        <option value="eight-way" disabled={draft.width !== draft.height}>8-way</option>
      </select></label>
    </div>
    {codeword && <>
      <div className="designer-settings">
        <label>Mystery verse
          <textarea wrap="off" rows={3} cols={32} value={draft.verse || ''} aria-describedby="verse-help"
            onChange={event => setDraft(current => ({ ...current, verse: event.target.value }))} />
          <span id="verse-help">Aim for 15 squares per row. Spaces become blocks. Press Enter for a new row.</span>
        </label>
      </div>
      <p>{missing ? `Letters still needed in the grid: ${missing}` : 'All 26 letters used.'}</p>
    </>}
    <p className="designer-grid-hint" role="status">{tapMode
      ? pickError || `${picks.length} selected. Tap empty squares in one across or down word. Tap again to remove. Use A+ below the grid.`
      : 'For A+, turn on Select squares in Tools, drag between two squares or Shift-click. Double click or right click to change blocks.'}</p>
    <div className="designer-layout">
      <div className="designer-board">
      <div className="designer-grid-wrap"><div className="designer-grid" data-selecting={tapMode || undefined} style={{ '--columns': draft.width }} role="grid" onPointerUp={finishSelection} onPointerCancel={() => { dragStart.current = null }} aria-label={`${name} design grid`}>
        {draft.solution.map((line, row) => [...line].map((letter, column) => {
          const key = `${row}-${column}`
          return <label data-square={key} data-paired={selection?.cells.includes(key) || undefined} data-score={scores.has(key) ? scoreClass(scores.get(key)) : undefined}
            className={`designer-cell${letter === '#' ? ' blocked' : ''}${active?.cells.includes(key) ? ' active' : ''}${focusedCell === key ? ' focused' : ''}`} key={key}>
            {type === 'crossword' && entries.numbers[key] && <span>{entries.numbers[key]}</span>}
            {letter !== '#' && <input ref={element => { cellRefs.current[key] = element }} aria-label={`Row ${row + 1}, column ${column + 1}`} readOnly value={letter === '.' ? '' : letter}
              onFocus={() => { if (!tapMode && focusedCell !== key) chooseCell(key) }}
              onPointerDown={event => startSelection(event, key)}
              onClick={() => {
                if (tapMode) tapSquare(key)
                else if (!suppressClick.current) chooseCell(key, repeatedPressRef.current)
                repeatedPressRef.current = false
              }}
              onKeyDown={event => {
                if (!tapMode) handleCellKey(event, key, row, column)
                else if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  tapSquare(key)
                }
              }} onDoubleClick={tapMode ? undefined : () => toggleBlock(row, column)}
              onContextMenu={event => { event.preventDefault(); if (!tapMode) toggleBlock(row, column) }} />}
            {letter === '#' && <button type="button" disabled={tapMode} aria-label={`Unblock row ${row + 1}, column ${column + 1}`} onClick={event => { if (event.detail === 0) toggleBlock(row, column) }} onDoubleClick={() => toggleBlock(row, column)} />}
          </label>
        }))}
      </div></div>
      {tapMode && selection && <LetterTool key={picks.join(',')} selection={selection} cell={focusedCell}
        solution={draft.solution} entries={entries} loadBank={loadBank} onPick={placeSuggestion} />}
      <div className="designer-selected-clue">
        {jigsaw && (row ? <>
          <label><strong>Row {row.number} ({row.words.map(word => word.length).join(', ')})</strong>
            <input value={rowText} onChange={event => setClue('across', row.number, event.target.value)}
              placeholder={row.words.map((_, i) => 'Clue ' + (i + 1)).join('; ')} />
          </label>
          <small>{row.words.length === 1 ? 'Enter one clue.' : `Enter ${row.words.length} clues separated by semicolons.`}</small>
          {rowText.split(';').map((part, index) => {
            const citation = clueCitation(part.trim())
            if (!citation) return null
            const query = new URLSearchParams({ search: citation.reference, version: citation.version })
            return <div key={index}><a href={`https://www.biblegateway.com/passage/?${query}`} target="_blank" rel="noopener noreferrer">
              Clue {index + 1} &middot; {citation.reference} ({citation.version}) on Bible Gateway
            </a></div>
          })}
        </> : <span>{focusedCell ? 'No across words in this row.' : 'Select a row to write its clues.'}</span>)}
        {type === 'crossword' && (active ? <>
          <div className="designer-clue-heading">
            <label htmlFor="designer-active-clue"><strong>{active.number} {active.direction === 'across' ? 'Across' : 'Down'} ({active.cells.length})</strong></label>
            <button className="designer-icon-button" type="button" onClick={formatClueReference} disabled={!trailingReference} aria-label="Standardise Bible reference" title="Standardise Bible reference">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 6a5 5 0 0 0-4-2H3v14h5a5 5 0 0 1 4 2 5 5 0 0 1 4-2h5V4h-5a5 5 0 0 0-4 2v14" />
              </svg>
            </button>
          </div>
          <input id="designer-active-clue" value={clueText} onChange={event => setClue(active.direction, active.number, event.target.value)} placeholder="Enter clue" />
        </> : <span>Select an answer in the grid to write its clue.</span>)}
        <div className="designer-word-slot">{active && /^[A-Z]{2,30}$/.test(pattern || '') && <div className="designer-word-link"><strong>{pattern}</strong>
          <select value={gatewayVersion} onChange={event => setGatewayVersion(event.target.value)} aria-label="Translation">
            {[...new Set([...versionOptions, ...addedTranslations, ...(wordDetails?.word === pattern ? wordDetails.versions : []), gatewayVersion])].map(version => <option key={version} value={version}>{version === 'NONE' ? 'None (generic)' : version}</option>)}
          </select>
          {wordDetails?.word === pattern && !wordDetails.exists && <button className="designer-icon-button" type="button" onClick={() => addWordVersion(gatewayVersion)} disabled={savingVersions} aria-label={`Add ${pattern} to word bank`} title="Add word to bank">+</button>}
          {wordDetails?.word === pattern && gatewayVersion !== 'NONE' && <a className="designer-icon-button" href={`https://www.biblegateway.com/quicksearch/?quicksearch=${encodeURIComponent(`"${pattern}"`)}&qs_version=${encodeURIComponent(gatewayVersion)}`} onClick={setRandomGatewayStart} onAuxClick={setRandomGatewayStart} onContextMenu={setRandomGatewayStart} target="_blank" rel="noopener noreferrer" aria-label={`Find verses with ${pattern} in ${gatewayVersion} on Bible Gateway`} title={`Find ${pattern} in ${gatewayVersion} on Bible Gateway`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
          </a>}
        </div>}</div>
      </div>
      {active && pattern?.includes('.') && <div className="designer-word-tools">
        <div className="designer-word-search"><strong>{pattern}</strong>
          <button className="designer-icon-button" type="button" onClick={searchWords} disabled={searching || !/^[A-Z.]{2,30}$/.test(pattern || '')} aria-label={`Find words matching ${pattern}`} title="Find matching words">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
          </button>
          {searching && <span>Searching…</span>}
        </div>
        {matches && <div className="designer-word-results" role="status">
          <div>{matches.length ? matches.map(item => <button type="button" key={item.word}
            className={item.scoreClass} disabled={item.scoring}
            title={item.score ? 'Place word in grid' : 'Score word without placing it'}
            onClick={() => selectWord(item)}>
            {item.word}
            <small>{item.scoring ? 'Scoring…' : item.failed ? 'Retry scoring' : item.score ||
              (item.versions.includes('NONE') ? 'generic' : item.versions.join(', ') || 'unassigned')}</small>
          </button>) : <span>No matches</span>}</div>
          {matches.length > 0 && <small>Select to score unfinished crossings. Select again to place. Red 0–2, amber 3–9, green 10+.</small>}
          {matches.length === 100 && <small>First 100 matches</small>}
        </div>}
      </div>}
      {focusedCell && !keyboardDismissed && grid[Number(focusedCell.split('-')[0])]?.[Number(focusedCell.split('-')[1])] === '.' &&
        <div className="designer-keyboard" aria-label={`${name} designer keyboard`}>
          {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((letters, index) => <div className="designer-keyboard-row" key={letters}>
            {index === 2 && <button className="designer-keyboard-direction" type="button" onPointerDown={event => event.preventDefault()} onClick={() => chooseCell(focusedCell, true)} disabled={!entries.byCell[focusedCell]?.across || !entries.byCell[focusedCell]?.down} aria-label={`Switch to ${selected?.direction === 'across' ? 'Down' : 'Across'}`} title={`Switch to ${selected?.direction === 'across' ? 'Down' : 'Across'}`}>{selected?.direction === 'across' ? '↓' : '→'}</button>}
            {[...letters].map(letter => <button type="button" key={letter} onPointerDown={event => event.preventDefault()} onClick={() => typeLetter(focusedCell, letter)}>{letter}</button>)}
            {index === 2 && <button type="button" onPointerDown={event => event.preventDefault()} onClick={() => deleteLetter()} aria-label="Delete letter">⌫</button>}
            {index === 2 && <button className="designer-keyboard-word-delete" type="button" onPointerDown={event => event.preventDefault()} onClick={clearSelectedWord} disabled={!active} aria-label="Clear selected word" title="Clear selected word">Word ⌫</button>}
          </div>)}
        </div>}
      </div>
      <div className="designer-sidebar">
      <details ref={toolsRef} className="all-clues designer-tools">
        <summary>Tools</summary>
        <LetterTool onPick={placeSuggestion} selection={selection} loadBank={loadBank} key={picks.join(',') + ':' + focusedCell + ':' + draft.solution.join('/')} solution={draft.solution} entries={entries} cell={focusedCell}>
          <button type="button" className="designer-icon-button designer-select-squares"
            aria-label="Select squares for A+" aria-pressed={tapMode} onClick={toggleTapMode}
            title={tapMode ? 'Cancel A+ selection' : 'Select squares for A+'}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="2" width="8" height="8" rx="2" />
              <rect x="14" y="14" width="8" height="8" rx="2" />
              <path d="M4 6l1.5 1.5L8 4.5M16 18l1.5 1.5L20 16.5" />
              <path opacity=".55" d="M15 3h6v6M9 21H3v-6" />
            </svg>
          </button>
        </LetterTool>
      </details>
      {jigsaw && <details className="all-clues designer-all-clues"><summary>Row clues</summary>
        <div className="clue-list">{rows.map(item => <button type="button" key={item.number}
          className={item === row ? 'selected' : ''}
          onClick={() => chooseCell(`${item.number - 1}-${item.start}`)}>
          <strong>{item.number}.</strong> {draft.clues.across[item.number] || item.words.join('; ')}
        </button>)}</div>
      </details>}
      {type === 'crossword' && <details className="all-clues designer-all-clues"><summary>All clues</summary>
        <div className="clue-columns">{['across', 'down'].map(direction => <div className="clue-list" key={direction}>
          <h2>{direction === 'across' ? 'Across' : 'Down'}</h2>
          {entries[direction].map(entry => <button type="button" className={active?.direction === direction && active.number === entry.number ? 'selected' : ''} key={entry.number}
            onClick={() => { setSelected({ direction, number: entry.number }); setFocusedCell(entry.cells[0]) }}>
            <strong>{entry.number}.</strong> {draft.clues[direction]?.[entry.number] || `(${entry.cells.length}) Add a clue`}
          </button>)}
        </div>)}</div>
      </details>}
      <details className="all-clues designer-translations">
        <summary>Translations</summary>
        <div className="clue-list">
          <form className="designer-add-translation" onSubmit={addTranslation}>
            <label>Add translation <input value={newVersion} onChange={event => setNewVersion(event.target.value.toUpperCase())} maxLength={20} placeholder="e.g. NLT" /></label>
            <button className="designer-icon-button" type="submit" disabled={!newVersion.trim()} aria-label="Add translation" title="Add translation">+</button>
          </form>
        </div>
      </details>
      </div>
    </div>
    <div className="designer-actions"><button className="primary-button" type="button" onClick={save}>Save JSON</button>
      <button className="designer-secondary-button" type="button" onClick={clearWords}
        disabled={draft.solution.every((row, index) => row === grid[index])}>Clear words</button>
    </div>
    {message && <p role="status">{message}</p>}
  </main>
}
