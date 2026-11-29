import {Minefield} from "./minefield";
import {planReveal, solverRevealOrigin, waveNotes} from "./soundPlan";
import {CountSetSolver} from "./solver";

function board(rows: string[]) {
  return Minefield.fromStrings(rows).reset()
}

test('a single number reveal plays one note, picked by its number', () => {
  const before = board(['*??', '???', '???'])
  const {sound} = planReveal(before, before.reveal({row: 1, col: 1}), {row: 1, col: 1})
  expect(sound).toEqual({kind: 'notes', steps: [1]})
})

test('opening around a number plays every uncovered note at once, with the number as root', () => {
  // the 4 in the middle has all its mines flagged; opening around it uncovers four 2s
  let b = board([
    '*?*',
    '???',
    '*?*',
  ])
  b = b.flag({row: 0, col: 0}).flag({row: 0, col: 2}).flag({row: 2, col: 0}).flag({row: 2, col: 2})
  b = b.reveal({row: 1, col: 1})
  const after = b.reveal({row: 1, col: 1})
  const {sound} = planReveal(b, after, {row: 1, col: 1})
  expect(sound).toEqual({kind: 'notes', steps: [2, 4]})
})

test('opening around a number is never a single note, even when every note matches', () => {
  // the 1 in the corner has its mine flagged; opening around it uncovers only 1s
  let b = board(['*?', '??'])
  b = b.flag({row: 0, col: 0}).reveal({row: 1, col: 1})
  const after = b.reveal({row: 1, col: 1})
  const {sound} = planReveal(b, after, {row: 1, col: 1})
  expect(sound.kind === 'notes' && sound.steps.length).toBeGreaterThan(1)
})

test('a clearing is a wave that climbs from the bottom of the scale', () => {
  const before = board(['?????', '?????', '????*'])
  const {sound, delays} = planReveal(before, before.reveal({row: 0, col: 0}), {row: 0, col: 0})
  expect(sound.kind).toBe('wave')
  if (sound.kind === 'wave') {
    const notes = waveNotes(sound.rings, false)
    expect(notes[0]).toEqual({ring: 0, degree: 0})
    expect(notes.map(n => n.degree)).toEqual(notes.map((_, i) => i))
  }
  expect(delays.get('0,0')).toBe(0)
})

test('during a solve, every clearing starts its climb over at the bottom', () => {
  // the old solver sound climbed with the whole board's progress, so late clearings started high
  let found = 0
  for (let attempt = 0; attempt < 5 && found < 2; attempt++) {
    const start = CountSetSolver.generateGuessFree(16, 16, 40)
    const boards: Minefield[] = []
    new CountSetSolver(start, m => boards.push(m)).solve()
    let prev = start
    boards.forEach((next, step) => {
      const origin = solverRevealOrigin(prev, next)
      if (origin) {
        const {sound} = planReveal(prev, next, origin)
        if (sound.kind === 'wave' && step > boards.length / 2) {
          expect(waveNotes(sound.rings, false)[0].degree).toBe(0)
          found++
        }
      }
      prev = next
    })
  }
  expect(found).toBeGreaterThan(0)
})

test('long clearings cap the climb at two octaves', () => {
  const notes = waveNotes(Array(40).fill(3), false)
  expect(notes.length).toBe(15)
  expect(notes[notes.length - 1]).toEqual({ring: 39, degree: 14})
})
