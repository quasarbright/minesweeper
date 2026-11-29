import {Index, Minefield} from "./minefield";

export function indexKey({row, col}: Index) {
  return `${row},${col}`
}

// How far the clearing has to travel to reach each newly uncovered cell, so the reveal can be
// drawn as a wave spreading out from the click. Distances run through the flood the way the
// flood itself spreads (outward from the clicked cell and from empty cells only), with diagonal
// steps costing √2 so the front comes out round rather than square.
// Returns a map from indexKey to distance; the clicked cell is 0 when it was newly uncovered.
export function revealDistances(before: Minefield, after: Minefield, origin: Index): Map<string, number> {
  const fresh = new Set<string>()
  for (const index of after.indices()) {
    if (after.getCell(index).revealed && !before.getCell(index).revealed) fresh.add(indexKey(index))
  }
  const dist = new Map<string, number>()
  if (fresh.size === 0) return dist

  // Dijkstra over a small grid: a sorted frontier is plenty fast at 600 cells
  const best = new Map<string, number>([[indexKey(origin), 0]])
  const frontier: {index: Index, d: number}[] = [{index: origin, d: 0}]
  while (frontier.length > 0) {
    frontier.sort((a, b) => b.d - a.d)
    const {index, d} = frontier.pop()!
    const key = indexKey(index)
    if (d > (best.get(key) ?? Infinity)) continue
    if (fresh.has(key)) dist.set(key, d)
    const isOrigin = key === indexKey(origin)
    // the flood only carries on past empty cells
    if (!isOrigin && after.getNeighborMineCount(index) !== 0) continue
    for (const n of after.getNeighborIndices(index)) {
      const nKey = indexKey(n)
      if (!fresh.has(nKey)) continue
      const nd = d + (n.row !== index.row && n.col !== index.col ? Math.SQRT2 : 1)
      if (nd < (best.get(nKey) ?? Infinity)) {
        best.set(nKey, nd)
        frontier.push({index: n, d: nd})
      }
    }
  }
  // anything the walk didn't reach (shouldn't happen) appears with the click
  fresh.forEach(key => { if (!dist.has(key)) dist.set(key, 0) })
  return dist
}

// Whole wave lasts at most this long, so big clearings stay quick
export const WAVE_MAX_MS = 420
// ...and a small one never crawls slower than this per cell of distance
export const WAVE_STEP_MS = 30

export function waveStepMs(maxDistance: number) {
  if (maxDistance <= 0) return WAVE_STEP_MS
  return Math.min(WAVE_STEP_MS, WAVE_MAX_MS / maxDistance)
}
