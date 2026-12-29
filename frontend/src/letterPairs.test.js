import test from 'node:test'
import assert from 'node:assert/strict'
import { wordSelection, topCombinations, groupedCounts } from './wordScoring.js'

test('pair selection orders endpoints and excludes blocks, letters and other words', () => {
  const solution = ['.A.#..', '......']
  const entries = { across: [{ number: 1, cells: ['0-0', '0-1', '0-2'] }], byCell: {
    '0-0': { across: 1 }, '0-1': { across: 1 }, '0-2': { across: 1 },
    '0-4': { across: 2 }, '1-0': { across: 3 }
  } }
  assert.deepEqual(wordSelection(solution, entries, ['0-2', '0-0']).cells, ['0-0', '0-2'])
  for (const key of ['0-0', '0-1', '0-3', '0-4', '1-0']) {
    assert.equal(wordSelection(solution, entries, ['0-0', key]), null)
  }
})

test('rank by joint across count times the available crossings', () => {
  const counts = { AA: 6, AB: 3, BA: 10, ZZ: 99 }
  assert.deepEqual(topCombinations(counts, { A: 2 }, { A: 1, B: 5 }), [
    { letter: 'AB', factors: [3, 2, 5], score: 30n },
    { letter: 'AA', factors: [6, 2, 1], score: 12n }
  ])
  assert.equal(topCombinations(counts, undefined, { A: 1 })[0].letter, 'BA')
  assert.equal(topCombinations(counts, { A: 1 })[0].letter, 'AA')
  assert.deepEqual(topCombinations(counts, {}), [])
})

test('consider all 676 pairs and return ten with alphabetical tie breaks', () => {
  const alphabet = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
  const counts = Object.fromEntries(alphabet.flatMap(a => alphabet.map(b => [a + b, 1])))
  counts.ZZ = 2
  assert.deepEqual(topCombinations(counts).map(item => item.letter),
    ['ZZ', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH', 'AI'])
})

test('vertical taps are ordered top to bottom and cannot turn a corner', () => {
  const cells = ['0-0', '1-0', '2-0', '3-0']
  const byCell = Object.fromEntries(cells.map(key => [key, { down: 1 }]))
  byCell['1-1'] = { across: 1 }
  const entries = { byCell, down: [{ number: 1, cells }] }
  const grid = ['..', '..', 'A.', '..']
  assert.deepEqual(wordSelection(grid, entries, ['3-0', '0-0', '1-0']),
    { direction: 'down', number: 1, cells: ['0-0', '1-0', '3-0'] })
  assert.equal(wordSelection(grid, entries, ['3-0', '0-0', '1-1']), null)
})

test('three picks group matching words and preserve missing crossing positions', () => {
  const bank = { lengths: new Map([[5, ['CATER', 'CAPER', 'CARES', 'CORES']]]) }
  const groups = groupedCounts('*A.**', bank)
  assert.deepEqual(groups, { CER: 2, CES: 1 })
  assert.deepEqual(topCombinations(groups, { C: 3 }, undefined, { S: 9 }),
    [{ letter: 'CES', factors: [1, 3, 9], score: 27n }])
})
