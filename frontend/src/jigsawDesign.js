import { standardizeBracketedReferences } from './bibleReferences.js'

export const jigsawSizes = Array.from({ length: 16 }, (_, i) => 3 * (i + 1))

export function jigsawRows(solution) {
  return solution.flatMap((line, index) => {
    const words = line.match(/[A-Z.]{2,}/g)
    return words ? [{ number: index + 1, words, start: line.indexOf(words[0]) }] : []
  })
}

export function jigsawFields(solution, clues) {
  const rows = jigsawRows(solution)
  if (!rows.length) return { error: 'Add at least one across word of two or more squares.' }
  const across = {}
  for (const { number, words } of rows) {
    const parts = (clues[number] || '').split(';').map(part => part.trim())
    if (parts.length !== words.length || parts.some(part => !part)) {
      return { error: `Row ${number} needs ${words.length} ${words.length === 1 ? 'clue' : 'clues separated by semicolons'}.` }
    }
    const { text, unknown } = standardizeBracketedReferences(parts.join('; '))
    if (unknown.length) return { error: `Check the Bible book in row ${number}: ${unknown.join(', ')}.` }
    across[number] = text
  }
  if (solution.some(line => line.includes('.'))) return { error: 'Fill all jigsaw squares before saving.' }
  return { solution, clues: { across } }
}
