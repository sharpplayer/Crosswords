import PuzzleLike from './PuzzleLike'
import { useEffect, useRef, useState } from 'react'

export default function CompletionDialog({ puzzle, count, onClose, like }) {
  const dialog = useRef(null)
  const [message, setMessage] = useState('')
  const canShare = !puzzle.underTest
  const kind = puzzle.type === 'story' ? 'story puzzle' : puzzle.type === 'riddle' ? 'riddle' : puzzle.type === 'wordsearch' ? 'wordsearch' : puzzle.type === 'codeword' ? 'codeword' : 'crossword'
  const text = `I solved “${puzzle.title}”! Can you solve this ${kind} too?`
  const url = `${window.location.origin}${puzzle.appearanceDate ? `/weekly/${puzzle.appearanceDate}` : `/puzzles/${puzzle.puzzleId}`}`

  useEffect(() => {
    const previous = document.activeElement
    dialog.current.showModal()
    return () => { previous?.focus() }
  }, [])

  async function share() {
    setMessage('')
    try {
      if (navigator.share) {
        await navigator.share({ title: puzzle.title, text, url })
      } else {
        await copy()
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setMessage('Sharing is unavailable. Copy the message instead.')
      }
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setMessage('Success message and puzzle link copied. Paste them into your post.')
    } catch {
      setMessage('Could not copy automatically. Select and copy the message below.')
    }
  }

  return <dialog ref={dialog} className="completion-dialog" aria-labelledby="completion-title" onCancel={onClose}>
    <h2 id="completion-title">Well done — you solved it!</h2>
    {like.ready && !like.liked && <div className="completion-like-prompt">
      <p>If you enjoyed this puzzle, please consider liking it. Your likes help us choose which puzzles to bring you in the future.</p>
      <PuzzleLike like={like} label={like.requiresSignIn ? 'Log in to like this puzzle' : 'Like this puzzle'} onSignIn={onClose} />
    </div>}
    {canShare && <p>Share your success and challenge a friend.</p>}
    {Number.isInteger(count) && <p>{count} {count === 1 ? 'completion' : 'completions'} recorded for this puzzle.</p>}
    {canShare && <>
      <p className="success-share-text">{text} <a href={url}>{url}</a></p>
      <p className="quiet-note">For Facebook, use Copy message and paste it into your post if the text is missing.</p>
    </>}
    <div className="completion-buttons">
      {canShare && <>
        <button type="button" className="primary-button" onClick={share}>Share success</button>
        <button type="button" className="share-button" onClick={copy}>Copy message</button>
      </>}
      <button type="button" className="share-button" onClick={onClose}>Close</button>
    </div>
    {canShare && <p role="status">{message}</p>}
  </dialog>
}
