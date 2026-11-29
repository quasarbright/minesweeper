import {Index, Minefield} from "./minefield";
import {revealDistances, waveStepMs} from "./wave";

// What a reveal should sound like, worked out from the board before and after it. Kept apart from
// the Web Audio code so it can be tested. Mike's spec (2026-11-29), and every click starts at C:
//   - one cell uncovered: C
//   - several cells at once without a clearing (opening around a number): one chord built up from
//     C, a note per cell: C, E, G, then on up the chord's notes (C E G C E G ...)
//   - a clearing: single notes climbing the C major scale from C, one per ring as the wave goes out
export type RevealSound =
    | {kind: 'none'}
    // chord steps: 0 is C, 1 is E, 2 is G, 3 the next C, ...
    | {kind: 'chord', steps: number[]}
    | {kind: 'wave', rings: number[], stepMs: number}

export interface RevealResult {
  sound: RevealSound
  // ms after the reveal at which each newly uncovered cell's cover should lift, by indexKey
  delays: Map<string, number>
}

export function planReveal(before: Minefield, after: Minefield, origin: Index): RevealResult {
  const dist = revealDistances(before, after, origin)
  const delays = new Map<string, number>()
  if (dist.size === 0 || after.isLoss()) return {sound: {kind: 'none'}, delays}
  const opensEmpty = Array.from(dist.keys()).some(key => {
    const [row, col] = key.split(',').map(Number)
    return after.getNeighborMineCount({row, col}) === 0
  })
  if (!opensEmpty) {
    return {sound: {kind: 'chord', steps: Array.from({length: dist.size}, (_, i) => i)}, delays}
  }
  const maxD = Math.max(...Array.from(dist.values()))
  const stepMs = waveStepMs(maxD)
  const rings: number[] = Array(Math.floor(maxD) + 1).fill(0)
  dist.forEach((d, key) => {
    rings[Math.floor(d)]++
    delays.set(key, Math.round(d * stepMs))
  })
  return {sound: {kind: 'wave', rings, stepMs}, delays}
}

// The solver only hands over boards, so its reveal's origin is found from what changed: a newly
// uncovered empty cell when it set off a clearing (the clearing spreads from there), else any
// newly uncovered cell.
export function solverRevealOrigin(before: Minefield, after: Minefield): Index | undefined {
  let any: Index | undefined
  for (const index of after.indices()) {
    if (after.getCell(index).revealed && !before.getCell(index).revealed) {
      if (after.getNeighborMineCount(index) === 0) return index
      any = any ?? index
    }
  }
  return any
}

// the longest climb: two octaves of the scale
export const MAX_WAVE_NOTES = 15

// The notes of a clearing's climb: scale degree 0, 1, 2, ... (C D E ...), each landing on the ring
// it plays with. Long clearings spread at most MAX_WAVE_NOTES notes evenly over their rings.
export function waveNotes(rings: number[]): {ring: number, degree: number}[] {
  const count = Math.min(rings.length, MAX_WAVE_NOTES)
  const notes = []
  for (let j = 0; j < count; j++) {
    const ring = count === 1 ? 0 : Math.round((j * (rings.length - 1)) / (count - 1))
    notes.push({ring, degree: j})
  }
  return notes
}
