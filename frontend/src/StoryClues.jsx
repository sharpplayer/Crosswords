export default function StoryClues({ sentences, entries, letters, active, chooseEntry }) {
  return <div className="story-text">{sentences.map((sentence, index) => {
    const selected = active && sentence.includes(`(${active.number}${active.direction === 'across' ? 'A' : 'D'})`)
    return <p key={index} className={selected ? 'story-sentence selected' : 'story-sentence'}>{sentence.split(/(\(\d+[AD]\))/g).map((part, partIndex) => {
      const match = part.match(/^\((\d+)([AD])\)$/)
      if (!match) return part
      const direction = match[2] === 'A' ? 'across' : 'down'
      const entry = entries[direction].find((item) => item.number === Number(match[1]))
      if (!entry) return part
      const isActive = active?.direction === direction && active.number === entry.number
      return <button key={partIndex} type="button" className={`story-blank${isActive ? ' selected' : ''}`} onClick={() => chooseEntry(entry)} aria-label={`${entry.number} ${direction}, ${entry.cells.length} letters`} aria-pressed={isActive}>
        <span>{entry.cells.map((key) => letters[key] || '_').join('')}</span><small>{match[1]}{match[2]}</small>
      </button>
    })}</p>
  })}</div>
}
