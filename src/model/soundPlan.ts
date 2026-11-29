import {Index, Minefield} from "./minefield";
import {revealDistances, waveStepMs} from "./wave";

// What a reveal should sound like, worked out from the board before and after it. Kept apart from
// the Web Audio code so it can be tested.
//
// Like 2048's merges, every uncovered cell has its own note: its number picks a step up the
// C major chord (0 is C, 1 is E, 2 is G, 3 the next C, ...). Cells uncovered together sound
// together, so opening around a number plays a real chord made of what it uncovered, and a single
// reveal plays one note.
// A clearing (anything that opens an empty cell) instead climbs the major scale from the bottom,
// one note per ring as the wave spreads: every clearing starts over at do.
export type RevealSound =
    | {kind: 'none'}
    | {kind: 'notes', steps: number[]}
    | {kind: 'wave', rings: number[], stepMs: number, chordSteps: number[]}

export interface RevealResult {
  sound: RevealSound
  // ms after the reveal at which each newly uncovered cell's cover should lift, by indexKey
  delays: Map<string, number>
}

export function planReveal(before: Minefield, after: Minefield, origin: Index): RevealResult {
  const dist = revealDistances(before, after, origin)
  const delays = new Map<string, number>()
  if (dist.size === 0 || after.isLoss()) return {sound: {kind: 'none'}, delays}
  const isChord = before.getCell(origin).revealed
  const cells = Array.from(dist.keys()).map(key => {
    const [row, col] = key.split(',').map(Number)
    return {row, col}
  })
  const counts = cells.map(index => after.getNeighborMineCount(index))
  // a chord also sounds the number that was clicked, so it always has a root under it
  const steps = uniqueSorted([...(isChord ? [before.getNeighborMineCount(origin)] : []), ...counts])
  // a chord click whose cells all share the root's note still sounds as a chord: add the next
  // chord tone above it
  if (isChord && steps.length === 1) steps.push(steps[0] + 1)
  if (!counts.includes(0)) {
    return {sound: {kind: 'notes', steps}, delays}
  }
  const maxD = Math.max(...Array.from(dist.values()))
  const stepMs = waveStepMs(maxD)
  const rings: number[] = Array(Math.floor(maxD) + 1).fill(0)
  dist.forEach((d, key) => {
    rings[Math.floor(d)]++
    delays.set(key, Math.round(d * stepMs))
  })
  return {sound: {kind: 'wave', rings, stepMs, chordSteps: isChord ? steps : []}, delays}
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

function uniqueSorted(xs: number[]) {
  return Array.from(new Set(xs)).sort((a, b) => a - b)
}

// the longest climb: two octaves of the scale
export const MAX_WAVE_NOTES = 15

// The notes of a clearing's climb: scale degree 0, 1, 2, ... (do re mi ...), each landing on the
// ring it plays with. Long clearings spread at most MAX_WAVE_NOTES notes evenly over their rings.
// After a chord, the climb starts just above the chord's root.
export function waveNotes(rings: number[], afterChord: boolean): {ring: number, degree: number}[] {
  const first = afterChord ? 1 : 0
  const count = Math.min(rings.length - first, MAX_WAVE_NOTES)
  const notes = []
  for (let j = 0; j < count; j++) {
    const ring = count === 1 ? first : first + Math.round((j * (rings.length - 1 - first)) / (count - 1))
    notes.push({ring, degree: j + first})
  }
  return notes
}
