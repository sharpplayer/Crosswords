export function unfinishedEntries(solution, entries) {
  return [...entries.across, ...entries.down].map(({ cells }) => ({
    cells,
    pattern: cells.map(cell => {
      const [row, column] = cell.split('-')
      return solution[row][column]
    }).join(''),
  })).filter(({ pattern }) => pattern.includes('.') && /[A-Z]/.test(pattern))
}

export function cellScores(unfinished, counts) {
  const scores = new Map()
  for (const { cells, pattern } of unfinished) {
    const count = counts[pattern]
    if (count == null || count >= 10) continue
    for (const [index, cell] of cells.entries()) {
      if (pattern[index] === '.') continue
      scores.set(cell, Math.min(scores.get(cell) ?? 10, count))
    }
  }
  return scores
}

export function scoringTemplates(solution, entries, active, word) {
  const positions = new Map(active.cells.map((cell, index) => [cell, index + 1]))
  const templates = []
  for (const entry of [...entries.across, ...entries.down]) {
    let position = 0
    const template = entry.cells.map(cell => {
      if (positions.has(cell)) {
        position = positions.get(cell)
        return word[position - 1]
      }
      const [row, column] = cell.split('-')
      return solution[row][column]
    }).join('')
    if (position > 0 && template.includes('.')) templates.push({ position, template })
  }
  return templates
}

export function scoreLabel(word, positions, score) {
  if (!positions.length) return 'No unfinished crossings'
  const crossings = [...positions].sort((a, b) => a - b)
  const locations = crossings.map(String)

  const letters = crossings.map(position => word[position - 1])
  return `${locations.join(', ')} - ${letters.join(', ')} - ${score === '100' ? '100+' : score}`
}

export function scoreClass(score) {
  if (score === null) return 'score-green'
  const count = Number(score)
  if (count <= 2) return 'score-red'
  if (count <= 9) return 'score-amber'
  return 'score-green'
}

export function topLetters(counts) {
  const candidates = []
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const factors = counts.map(direction => direction[letter] ?? 0)
    const score = factors.reduce((product, count) => product * count, 1)
    if (factors.length && score > 0) candidates.push({ letter, factors, score })
  }
  return candidates.sort((a, b) => b.score - a.score).slice(0, 5)
}
