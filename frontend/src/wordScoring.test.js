import test from 'node:test'
import assert from 'node:assert/strict'
import { scoringTemplates, scoreLabel, scoreClass, unfinishedEntries, cellScores, topLetters } from './wordScoring.js'

test('V in completed ISHVI keeps the orange score from V.. down', () => {
  const entries = {
    across: [{ cells: ['0-0', '0-1', '0-2', '0-3', '0-4'] }],
    down: [{ cells: ['0-3', '1-3', '2-3'] }],
  }
  const partial = unfinishedEntries(['ISHVI', '###.O', '###.N'], entries)
  const scores = cellScores(partial, { 'V..': 3 })
  assert.equal(scoreClass(scores.get('0-3')), 'score-amber')
  assert.equal(scores.has('1-3'), false)
  assert.equal(scores.has('2-3'), false)
  assert.equal(scores.has('0-2'), false)
})

test('partial words colour only letters using the lower crossing count', () => {
  const entries = {
    across: [{ cells: ['0-0', '0-1', '0-2'] }, { cells: ['1-0', '1-1', '1-2'] }],
    down: [{ cells: ['0-0', '1-0'] }, { cells: ['0-1', '1-1'] }, { cells: ['0-2', '1-2'] }],
  }
  const partial = unfinishedEntries(['AB.', '.C.'], entries)
  assert.deepEqual(partial.map(entry => entry.pattern), ['AB.', '.C.', 'A.'])
  const scores = cellScores(partial, { 'AB.': 9, '.C.': 10, 'A.': 2 })
  assert.deepEqual(Object.fromEntries(scores), { '0-0': 2, '0-1': 9 })
  assert.equal(cellScores(partial, { 'AB.': 0, 'A.': 3 }).get('0-0'), 0)
})

test('preview includes only unfinished crossings without writing to the grid', () => {
  const solution = Object.freeze(['.A.', '.O.', 'SL.'])
  const active = { cells: ['0-0', '0-1', '0-2'] }
  const entries = {
    across: [active, { cells: ['1-0', '1-1', '1-2'] }, { cells: ['2-0', '2-1', '2-2'] }],
    down: [0, 1, 2].map(column => ({ cells: [0, 1, 2].map(row => `${row}-${column}`) })),
  }
  assert.deepEqual(scoringTemplates(solution, entries, active, 'CAT'), [
    { position: 1, template: 'C.S' },
    { position: 3, template: 'T..' },
  ])
})

test('labels distinguish ties, zero, capped scores and completion', () => {
  assert.equal(scoreLabel('CAT', [3, 1], '0'), '1, 3 - C, T - 0')
  assert.equal(scoreLabel('CAT', [2], '100'), '2 - A - 100+')
  assert.equal(scoreLabel('CAT', [], null), 'No unfinished crossings')
})

test('score colours cover both thresholds, capped scores and no unfinished crossings', () => {
  assert.equal(scoreClass('0'), 'score-red')
  assert.equal(scoreClass('2'), 'score-red')
  assert.equal(scoreClass('3'), 'score-amber')
  assert.equal(scoreClass('9'), 'score-amber')
  assert.equal(scoreClass('10'), 'score-green')
  assert.equal(scoreClass('100'), 'score-green')
  assert.equal(scoreClass(null), 'score-green')
})

test('rank letters by the product of exact counts in available directions', () => {
  assert.deepEqual(topLetters([{ A: 11, B: 3, C: 50 }, { A: 1, B: 4 }]), [
    { letter: 'B', factors: [3, 4], score: 12 },
    { letter: 'A', factors: [11, 1], score: 11 },
  ])
  assert.deepEqual(topLetters([{ A: 3 }, { B: 4 }]), [])
  assert.deepEqual(topLetters([]), [])
})

test('show only the five highest scores with alphabetical ties', () => {
  const results = topLetters([{ B: 5, A: 5, Z: 12, C: 3, E: 2, D: 2 }])
  assert.deepEqual(results.map(item => item.letter), ['Z', 'A', 'B', 'C', 'D'])
})
