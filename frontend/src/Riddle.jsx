import CompletionDialog from './CompletionDialog'
import { useEffect, useRef, useState } from 'react'

function loadProgress(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    return saved && typeof saved === 'object' ? saved : {}
  } catch {
    return {}
  }
}

export default function Riddle({ puzzle, onSignIn, onCompletionChange, like }) {
  const storageKey = `riddle:weekly:${puzzle.appearanceDate}:${puzzle.puzzleId}`
  const [progress, setProgress] = useState(() => loadProgress(storageKey))
  const [message, setMessage] = useState('')
  const [feedback, setFeedback] = useState([])
  const [busy, setBusy] = useState(false)
  const [completionPrompt, setCompletionPrompt] = useState(null)
  const [storageWarning, setStorageWarning] = useState(false)
  const [mobileKeyboard, setMobileKeyboard] = useState(() => window.matchMedia('(max-width: 620px), (pointer: coarse)').matches)
  const [activeBox, setActiveBox] = useState(null)
  const [keyboardDismissed, setKeyboardDismissed] = useState(false)
  const inputRefs = useRef({})
  const revision = useRef(0)
  const preview = puzzle.access === 'PREVIEW'
  const completed = progress.completed === true

  useEffect(() => {
    onCompletionChange(completed)
  }, [completed, onCompletionChange])

  const linkLength = puzzle.link?.wordLengths.reduce((sum, length) => sum + length, 0) || 0

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(progress))
      setStorageWarning(false)
    } catch {
      setStorageWarning(true)
    }
  }, [storageKey, progress])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 620px), (pointer: coarse)')
    const update = () => setMobileKeyboard(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  function retryPuzzle() {
    setFeedback([])
    revision.current += 1
    setProgress({})
    setMessage('')
    setActiveBox(null)
    setKeyboardDismissed(false)
  }

  function deleteLetter(group, index, length) {
    if (preview || completed) return
    const target = letterAt(group, index) ? index : Math.max(0, index - 1)
    enter(group, target, '', length)
    inputRefs.current[`${group}:${target}`]?.focus()
  }

  function letterAt(group, index) {
    const value = progress.answers?.[group]?.[index]
    return typeof value === 'string' && /^[A-Z]$/.test(value) ? value : ''
  }

  function enter(group, index, text, length) {
    if (preview || completed) return
    setFeedback((current) => current.filter((item) => item.part !== group))
    const letters = text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, length - index)
    revision.current += 1
    setMessage('')
    setProgress((current) => {
      const answer = { ...current.answers?.[group] }
      if (!letters) answer[index] = ''
      for (let offset = 0; offset < letters.length; offset += 1) answer[index + offset] = letters[offset]
      return { ...current, answers: { ...current.answers, [group]: answer } }
    })
    if (letters) inputRefs.current[`${group}:${Math.min(index + letters.length, length - 1)}`]?.focus()
  }

  function answerBox(group, index, length, label) {
    return <input
      key={index}
      className={`riddle-answer-box${feedback.some((item) => item.part === group && item.targets.includes(String(index))) ? ' check-error' : ''}`}
      aria-invalid={feedback.some((item) => item.part === group && item.targets.includes(String(index))) || undefined}
      aria-label={`${label}, letter ${index + 1} of ${length}`}
      ref={(element) => { inputRefs.current[`${group}:${index}`] = element }}
      value={letterAt(group, index)}
      disabled={preview || completed}
      autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false}
      readOnly
      inputMode="none"
      onFocus={() => {
        setActiveBox({ group, index, length })
        setKeyboardDismissed(false)
      }}
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.focus()
        setActiveBox({ group, index, length })
        setKeyboardDismissed(false)
      }}
      onContextMenu={(event) => event.preventDefault()}
      onSelect={(event) => event.currentTarget.setSelectionRange(0, 0)}
      onPaste={(event) => {
        event.preventDefault()
        enter(group, index, event.clipboardData.getData('text'), length)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Backspace') {
          event.preventDefault()
          deleteLetter(group, index, length)
        } else if (/^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault()
          enter(group, index, event.key, length)
        } else if (event.key === 'Delete') {
          event.preventDefault()
          enter(group, index, '', length)
        } else if (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(event.key)) {
          event.preventDefault()
          const delta = ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1
          inputRefs.current[`${group}:${index + delta}`]?.focus()
        }
      }}
    />
  }

  function clueWithBadges(text, clueKey) {
    if (text == null) return <span className="riddle-locked">Clue available with a subscription</span>
    return text.split(/([A-Z]{2,})/g).map((part, partIndex) => {
      if (!/^[A-Z]{2,}$/.test(part)) return part
      return <span className="riddle-helper-word" key={partIndex} role="group" aria-label={part}>
        {[...part].map((letter, index) => {
          const key = `${clueKey}:${partIndex}:${index}`
          const mark = [1, 2].includes(progress.marks?.[key]) ? progress.marks[key] : 0
          const state = ['unmarked', 'in', 'out'][mark]
          return <button key={index} type="button" disabled={completed} className={`helper-letter helper-${state}`}
            aria-label={`${letter} in ${part}, letter ${index + 1}: ${state}. Mark ${['in', 'out', 'unmarked'][mark]}.`}
            title={`${state} — tap to mark ${['in', 'out', 'unmarked'][mark]}`}
            onContextMenu={(event) => event.preventDefault()}
            onClick={() => setProgress((current) => ({
              ...current, marks: { ...current.marks, [key]: ((current.marks?.[key] || 0) + 1) % 3 },
            }))}>{letter}<span className="helper-mark" aria-hidden="true">{['', '+', '×'][mark]}</span></button>
        })}
      </span>
    })
  }

  function answer(group, length) {
    return Array.from({ length }, (_, index) => letterAt(group, index) || '.').join('')
  }

  async function checkAnswers(event) {
    event.preventDefault()
    if (preview || completed || busy) return
    const answers = puzzle.riddles.map((riddle) => answer(`riddle:${riddle.id}`, riddle.answerLength))
    const linkAnswer = puzzle.link ? answer('connection', linkLength) : undefined
    const checkedRevision = revision.current
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(puzzle.appearanceDate ? `/api/weekly/${puzzle.appearanceDate}/check` : `/api/puzzles/${puzzle.puzzleId}/check`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, linkAnswer }),
      })
      if (!response.ok) throw new Error(response.status === 404 ? 'This puzzle is no longer available for checking.' : 'Could not check answers. Please try again.')
      const result = await response.json()
      if (revision.current === checkedRevision) {
        setFeedback(result.feedback || [])
        if (result.complete && result.correct) {
          setCompletionPrompt({ count: result.completionCount })
          setProgress((current) => ({ ...current, completed: true }))
          setActiveBox(null)
        }
        setMessage(result.complete && result.correct ? 'Well done — you solved the puzzle!' : '')
      }
    } catch (error) {
      if (revision.current === checkedRevision) {
        setMessage(error.message || 'Could not check answers. Please try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  return <section className="play-area riddle-area" aria-labelledby="riddle-title">
    <div className="puzzle-intro">
    <div className="puzzle-intro-text">
    <p className="eyebrow">Riddle{puzzle.appearanceDate && ` · ${puzzle.appearanceDate}`}</p>
    <h1 id="riddle-title" className="visually-hidden">{puzzle.title}</h1>
    {puzzle.note && <p className="riddle-instructions">{puzzle.note}</p>}
    </div>
    </div>
    <p className="riddle-legend"><span>Tap a helper letter:</span> unmarked → <strong>+ in</strong> → <span className="legend-out">× out</span> → unmarked.</p>
    {preview && <div className="archive-notice">
      <h2>This riddle is in preview</h2><p>Its four-week free period has ended. Only selected clues are shown.</p>
      <a className="primary-button" href="/">Play the latest weekly</a>{' '}
      <button className="share-button" type="button" onClick={onSignIn}>Log in / register</button>
    </div>}
    <form onSubmit={checkAnswers}>
      <div className="riddle-cards">
        {puzzle.riddles.map((riddle, riddleIndex) => <section className="riddle-card" key={riddle.id} aria-labelledby={`heading-${riddle.id}`}>
          <div className="riddle-card-heading"><h2 id={`heading-${riddle.id}`}>Riddle {riddleIndex + 1}</h2><span>{riddle.answerLength} letters ↓</span></div>
          <div className="riddle-clues">
            {riddle.clues.map((clue, index) => <div className={`riddle-clue-row${feedback.some((item) => item.part === `riddle:${riddle.id}` && item.targets.includes(String(index))) ? ' check-clue-error' : ''}`} key={index}>
              <div className="riddle-clue-text">{clueWithBadges(clue, `${riddle.id}:${index}`)}</div>
              {answerBox(`riddle:${riddle.id}`, index, riddle.answerLength, `Riddle ${riddleIndex + 1}`)}
            </div>)}
          </div>
          <p className="riddle-whole">{riddle.wholeClue}</p>
        </section>)}
      </div>
      {puzzle.link && <section className="riddle-connection" aria-labelledby="connection-title">
        <p className="eyebrow">The connection</p><h2 id="connection-title">What links the three riddle answers?</h2>
        <p className="connection-lengths">{puzzle.link.wordLengths.join(', ')} letters</p>
        <div className="connection-words">
          {puzzle.link.wordLengths.map((length, wordIndex) => {
            const offset = puzzle.link.wordLengths.slice(0, wordIndex).reduce((sum, size) => sum + size, 0)
            return <div className="connection-word" key={wordIndex} role="group" aria-label={`Connection word ${wordIndex + 1}`}>
              {Array.from({ length }, (_, index) => answerBox('connection', offset + index, linkLength, 'Connection'))}
            </div>
          })}
        </div>
      </section>}
      <div className="puzzle-actions">
        {completed
          ? <button className="primary-button" type="button" onClick={retryPuzzle}>Retry</button>
          : !preview && <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Check answers'}</button>}
        {message && <p role="status">{message}</p>}
        {!completed && <div role="status">{feedback.map((item) => <p key={item.part}>{item.message}</p>)}</div>}
        <p className="quiet-note">{storageWarning ? 'Progress cannot be saved on this device right now. Keep this page open to retain your entries.' : 'Your answers and helper marks are saved on this device.'}</p>
      </div>
    </form>
    {!completed && mobileKeyboard && activeBox && !keyboardDismissed && !preview && (
      <div className="letter-keyboard riddle-keyboard" aria-label="Riddle keyboard">
        {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((row, rowIndex) => (
          <div className="keyboard-row" key={row}>
            {[...row].map((letter) => <button type="button" key={letter}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => enter(activeBox.group, activeBox.index, letter, activeBox.length)}>{letter}</button>)}
            {rowIndex === 2 && <>
              <button className="keyboard-special" type="button" aria-label="Delete letter"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => deleteLetter(activeBox.group, activeBox.index, activeBox.length)}>⌫</button>
              <button className="keyboard-special" type="button" aria-label="Hide keyboard"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => setKeyboardDismissed(true)}>▾</button>
            </>}
          </div>
        ))}
      </div>
    )}
    {completionPrompt && <CompletionDialog like={like} puzzle={puzzle} count={completionPrompt.count} onClose={() => setCompletionPrompt(null)} />}
  </section>
}
