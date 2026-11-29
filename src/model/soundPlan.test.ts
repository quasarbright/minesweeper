import {Minefield} from "./minefield";
import {planReveal, solverRevealOrigin, waveNotes} from "./soundPlan";
import {CountSetSolver} from "./solver";

// one test per rule of Mike's spec (2026-11-29)

function board(rows: string[]) {
  return Minefield.fromStrings(rows).reset()
}

test('a single cell reveal plays C, whatever its number', () => {
  const before = board(['*?*', '???', '*?*'])
  const {sound} = planReveal(before, before.reveal({row: 1, col: 1}), {row: 1, col: 1})
  expect(sound).toEqual({kind: 'chord', steps: [0]})
})

test('opening several cells without a clearing plays one chord up from C, a note per cell', () => {
  // the 4 in the middle has all its mines flagged; opening around it uncovers four cells
  let b = board(['*?*', '???', '*?*'])
  b = b.flag({row: 0, col: 0}).flag({row: 0, col: 2}).flag({row: 2, col: 0}).flag({row: 2, col: 2})
  b = b.reveal({row: 1, col: 1})
  const {sound} = planReveal(b, b.reveal({row: 1, col: 1}), {row: 1, col: 1})
  // C E G C
  expect(sound).toEqual({kind: 'chord', steps: [0, 1, 2, 3]})
})

test('two cells opened together are C and E', () => {
  // the 1 in the corner has its mine flagged; opening around it uncovers two cells
  let b = board(['*?', '??'])
  b = b.flag({row: 0, col: 0}).reveal({row: 1, col: 1})
  const {sound} = planReveal(b, b.reveal({row: 1, col: 1}), {row: 1, col: 1})
  expect(sound).toEqual({kind: 'chord', steps: [0, 1]})
})

test('a clearing plays single notes climbing the scale from C, one per ring', () => {
  const before = board(['?????', '?????', '????*'])
  const {sound, delays} = planReveal(before, before.reveal({row: 0, col: 0}), {row: 0, col: 0})
  expect(sound.kind).toBe('wave')
  if (sound.kind === 'wave') {
    const notes = waveNotes(sound.rings)
    expect(notes.map(n => n.degree)).toEqual(notes.map((_, i) => i))
    expect(notes.map(n => n.ring)).toEqual(notes.map((_, i) => i))
  }
  expect(delays.get('0,0')).toBe(0)
})

test('every click starts at C: no carry-over, even late in a solve', () => {
  let checked = 0
  for (let attempt = 0; attempt < 5 && checked < 4; attempt++) {
    const start = CountSetSolver.generateGuessFree(16, 16, 40)
    const boards: Minefield[] = []
    new CountSetSolver(start, m => boards.push(m)).solve()
    let prev = start
    boards.forEach((next, step) => {
      const origin = solverRevealOrigin(prev, next)
      if (origin && step > boards.length / 2) {
        const {sound} = planReveal(prev, next, origin)
        if (sound.kind === 'wave') { expect(waveNotes(sound.rings)[0].degree).toBe(0); checked++ }
        if (sound.kind === 'chord') { expect(sound.steps[0]).toBe(0); checked++ }
      }
      prev = next
    })
  }
  expect(checked).toBeGreaterThan(0)
})

test('long clearings cap the climb at two octaves', () => {
  const notes = waveNotes(Array(40).fill(3))
  expect(notes.length).toBe(15)
  expect(notes[notes.length - 1]).toEqual({ring: 39, degree: 14})
})
