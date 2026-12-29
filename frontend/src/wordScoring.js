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

export function wordSelection(solution, entries, keys) {
  if (!keys.length || new Set(keys).size !== keys.length) return null
  for (const key of keys) {
    const [row, column] = key.split('-')
    if (solution[row]?.[column] !== '.') return null
  }
  for (const direction of ['across', 'down']) {
    const number = entries.byCell[keys[0]]?.[direction]
    if (number == null || !keys.every(key => entries.byCell[key]?.[direction] === number)) continue
    const entry = entries[direction].find(item => item.number === number)
    return { direction, number, cells: entry.cells.filter(key => keys.includes(key)) }
  }
  return null
}

export function groupedCounts(pattern, bank) {
  const positions = [...pattern].flatMap((char, index) => char === '*' ? [index] : [])
  const matches = new RegExp('^' + pattern.replaceAll('*', '.') + '$')
  const counts = {}
  for (const word of bank.lengths.get(pattern.length) || []) {
    if (!matches.test(word)) continue
    const letters = positions.map(index => word[index]).join('')
    counts[letters] = (counts[letters] || 0) + 1
  }
  return counts
}

export function topCombinations(main, ...crossings) {
  const candidates = []
  for (const [letter, count] of Object.entries(main)) {
    const factors = [count]
    crossings.forEach((counts, index) => {
      if (counts) factors.push(counts[letter[index]] ?? 0)
    })
    const score = factors.reduce((product, factor) => product * BigInt(factor), 1n)
    if (score > 0n) candidates.push({ letter, factors, score })
  }
  return candidates.sort((a, b) => a.score === b.score ? a.letter.localeCompare(b.letter)
    : a.score > b.score ? -1 : 1).slice(0, 10)
}
