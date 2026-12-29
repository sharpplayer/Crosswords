import test from 'node:test'
import assert from 'node:assert/strict'
import { jigsawFields, jigsawRows, jigsawSizes } from './jigsawDesign.js'

const solution = ['AB#CDE', 'A#B#C#', '#FG##H']

test('jigsaw uses whole pieces and counts only across words by physical row', () => {
  assert.deepEqual(jigsawSizes, [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48])
  assert.deepEqual(jigsawRows(solution), [
    { number: 1, words: ['AB', 'CDE'], start: 0 },
    { number: 3, words: ['FG'], start: 1 }
  ])
})

test('each across word requires one nonempty clue', () => {
  for (const value of ['', 'one', 'one; ', ';two', 'one;;two', 'one;two;three']) {
    assert.match(jigsawFields(solution, { 1: value, 3: 'three' }).error, /Row 1/)
  }
  assert.match(jigsawFields(solution, { 1: 'one;two' }).error, /Row 3/)
})

test('export normalizes both references and omits unused rows', () => {
  const fields = jigsawFields(solution, { 1: 'One (john 1:1);Two (john 1:2)', 2: 'old', 3: 'Three' })
  assert.deepEqual(fields, { solution, clues: { across: { 1: 'One (John 1:1); Two (John 1:2)', 3: 'Three' } } })
})
