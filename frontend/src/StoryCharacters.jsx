export default function StoryCharacters({ puzzle, letters, slots, onChange, completed }) {
  const cells = puzzle.highlightedCells
  const total = puzzle.characterLengths.reduce((sum, length) => sum + length, 0)
  function place(key) {
    const next = Array.from({ length: total }, (_, index) => slots[index] || null)
    const empty = next.indexOf(null)
    if (empty >= 0) {
      next[empty] = key
      onChange(next)
    }
  }
  let offset = 0
  return <section className="story-characters" aria-label="Story characters">
    <h2>Who are the two characters?</h2>
    <p>Tap a highlighted letter to place it in the next blank. Tap a placed letter to return it.</p>
    <div className="story-tiles" aria-label="Highlighted letters">{cells.map((key, index) => <button type="button" key={key} disabled={completed || !letters[key] || slots.includes(key)} onClick={() => place(key)} aria-label={`Highlighted letter ${index + 1}: ${letters[key] || 'empty'}`} className="story-tile">{slots.includes(key) ? '' : letters[key] || ''}</button>)}</div>
    <div className="story-names">{puzzle.characterLengths.map((length, word) => {
      const start = offset
      offset += length
      return <div key={word} className="story-tiles" role="group" aria-label={`Character ${word + 1}, ${length} letters`}>{Array.from({ length }, (_, position) => {
        const index = start + position
        return <button type="button" key={index} className="story-tile" disabled={completed || !slots[index]} aria-label={`Character ${word + 1}, letter ${position + 1}: ${letters[slots[index]] || 'empty'}`} onClick={() => onChange(Array.from({ length: total }, (_, i) => i === index ? null : slots[i] || null))}>{letters[slots[index]] || ''}</button>
      })}</div>
    })}</div>
  </section>
}
