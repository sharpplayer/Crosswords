const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

export function missingLetters(solution) {
  const used = new Set(solution.join(''))
  return [...letters].filter(letter => !used.has(letter)).join(' ')
}

export function createAlphabet() {
  const key = [...letters]
  for (let i = key.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[key[i], key[j]] = [key[j], key[i]]
  }
  return key.join('')
}

export function codewordFields(solution, text = '', alphabet = createAlphabet()) {
  const verse = text.toUpperCase().replaceAll(' ', '#').split('\n')
  if (!/[A-Z]/.test(verse.join('')) || verse.some(row => /[^A-Z#]/.test(row))) {
    return { error: 'Enter a mystery verse using letters, spaces or #.' }
  }
  const width = verse.reduce((max, row) => Math.max(max, row.length), 0)
  if (solution.some(row => row.includes('.'))) return { error: 'Fill every open grid square before saving.' }
  const missing = missingLetters(solution)
  if (missing) return { error: `Add the missing letters to the grid: ${missing}` }

  return {
    alphabet,
    grid: solution.map(row => [...row].map(letter => alphabet.indexOf(letter) + 1)),
    hints: [1, 2, 3],
    verse: verse.map(row => row.padEnd(width, '#'))
  }
}
