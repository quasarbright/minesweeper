import {Minefield} from "./minefield";
import {indexKey, revealDistances, waveStepMs, WAVE_MAX_MS} from "./wave";

function board(rows: string[]) {
  return Minefield.fromStrings(rows).reset()
}

test('a flood gets distances that grow outward from the click', () => {
  const before = board([
    '?????',
    '?????',
    '?????',
    '????*',
  ])
  const origin = {row: 0, col: 0}
  const after = before.reveal(origin)
  const d = revealDistances(before, after, origin)
  expect(d.get(indexKey(origin))).toBe(0)
  expect(d.get('0,1')).toBe(1)
  expect(d.get('1,1')).toBeCloseTo(Math.SQRT2)
  expect(d.get('0,4')).toBe(4)
  // every uncovered cell has a distance, the mine has none
  expect(d.size).toBe(19)
  expect(d.has('3,4')).toBe(false)
})

test('the wave travels around walls of numbers, not through them', () => {
  // the right column is only reachable around the bottom
  const before = board([
    '??*??',
    '??*??',
    '??*??',
    '?????',
    '?????',
  ])
  const origin = {row: 0, col: 0}
  const after = before.reveal(origin)
  const d = revealDistances(before, after, origin)
  // straight-line distance is 4; around the wall it's much further
  expect(d.get('0,4')!).toBeGreaterThan(5)
})

test('a single number reveal is one cell at distance 0', () => {
  const before = board(['*?', '??'])
  const origin = {row: 1, col: 1}
  const after = before.reveal(origin)
  const d = revealDistances(before, after, origin)
  expect([...d.entries()]).toEqual([['1,1', 0]])
})

test('nothing new uncovered means no wave', () => {
  const before = board(['*?', '??'])
  expect(revealDistances(before, before, {row: 0, col: 1}).size).toBe(0)
})

test('big waves are capped in total time', () => {
  expect(waveStepMs(40) * 40).toBeLessThanOrEqual(WAVE_MAX_MS)
  expect(waveStepMs(3)).toBe(30)
})
