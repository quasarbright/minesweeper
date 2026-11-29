// Every sound is synthesized here with Web Audio, one short recipe each, one gesture each:
//   flag    a falling wooden knock (planting it); unflag is the same knock rising (pulling it out)
//   reveal  a short dry tap
//   chord   opening around a number: do-mi-so strummed together
//   wave    soft mallet notes climbing the major scale, one per ring of the clearing, timed to
//           land as each ring opens (starting on the chord when a chord click set it off)
//   solve   a short note per solver step, rising with how much of the board is cleared
//   win     do-mi-so climbed up to the high do, ringing out

const MUTE_KEY = 'minesweeper-muted'

let ctx: AudioContext | undefined
let master: GainNode | undefined
let muted = readMuted()
const listeners = new Set<(muted: boolean) => void>()

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function isMuted() {
  return muted
}

export function setMuted(value: boolean) {
  muted = value
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
    // private mode: the setting just won't stick
  }
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.01)
  listeners.forEach(l => l(value))
}

export function onMutedChange(listener: (muted: boolean) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// the context is made on the first sound, which always follows a tap or click
function audio(): AudioContext | undefined {
  if (muted) return undefined
  if (!ctx) {
    const AC = window.AudioContext ?? (window as any).webkitAudioContext
    if (!AC) return undefined
    ctx = new AC() as AudioContext
    master = ctx.createGain()
    master.gain.value = 1
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    master.connect(comp).connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume().then()
  return ctx
}

function env(c: AudioContext, start: number, peak: number, attack: number, decay: number) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, start)
  g.gain.linearRampToValueAtTime(peak, start + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay)
  g.connect(master!)
  return g
}

// a hollow wooden knock: a sine with a fast pitch slide and a quick decay
function knock(from: number, to: number, peak: number) {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.005
  const osc = c.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + 0.07)
  osc.connect(env(c, t, peak, 0.003, 0.11))
  osc.start(t)
  osc.stop(t + 0.15)
}

export function playFlag() {
  knock(520, 210, 0.55)
}

export function playUnflag() {
  knock(210, 520, 0.4)
}

// a short dry tap: a triangle blip that's over almost before it starts
export function playReveal() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.005
  const osc = c.createOscillator()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(1250, t)
  osc.frequency.exponentialRampToValueAtTime(900, t + 0.03)
  osc.connect(env(c, t, 0.3, 0.002, 0.045))
  osc.start(t)
  osc.stop(t + 0.07)
}

// the major scale, in semitones above the root: every climbing sound walks up it, do re mi...
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const ROOT = 523.25 // C5

function degree(d: number) {
  return ROOT * Math.pow(2, (12 * Math.floor(d / 7) + MAJOR[((d % 7) + 7) % 7]) / 12)
}

// a soft mallet note: a sine plus a quieter octave that dies faster
function mallet(c: AudioContext, t: number, freq: number, peak: number, decay = 0.32) {
  const osc = c.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = freq
  osc.connect(env(c, t, peak, 0.004, decay))
  osc.start(t)
  osc.stop(t + decay + 0.08)
  const osc2 = c.createOscillator()
  osc2.type = 'sine'
  osc2.frequency.value = freq * 2
  osc2.connect(env(c, t, peak * 0.35, 0.003, decay * 0.3))
  osc2.start(t)
  osc2.stop(t + decay * 0.3 + 0.05)
}

// the longest climb: two octaves of the scale
const MAX_NOTES = 15

// A clearing climbs the scale one note at a time as its rings open: do, re, mi, ... timed to the
// wave. ringSizes[i] is how many cells open in ring i; stepMs is the time between rings.
// A clearing started by a chord click (opening around a number) starts on that chord.
export function playWave(ringSizes: number[], stepMs: number, fromChord = false) {
  const c = audio()
  if (!c) return
  const rings = ringSizes.length
  const t0 = c.currentTime + 0.01
  if (fromChord) strum(c, t0, 0.2)
  const first = fromChord ? 1 : 0
  const notes = Math.min(rings - first, MAX_NOTES)
  if (notes <= 0) return
  const biggest = Math.max(...ringSizes)
  for (let j = 0; j < notes; j++) {
    const ring = notes === 1 ? first : first + Math.round((j * (rings - 1 - first)) / (notes - 1))
    const t = t0 + (ring * stepMs) / 1000
    // louder where more of the board opens
    const weight = 0.5 + 0.5 * Math.sqrt(ringSizes[ring] / biggest)
    mallet(c, t, degree(j + (fromChord ? 2 : 0)), 0.2 * weight)
  }
}

// the home chord (do mi so), strummed quickly from the bottom
function strum(c: AudioContext, t: number, peak: number) {
  ;[0, 2, 4].forEach((d, i) => mallet(c, t + i * 0.018, degree(d), peak, 0.4))
}

// opening every cell around a number at once: a chord instead of a single tap
export function playChord() {
  const c = audio()
  if (!c) return
  strum(c, c.currentTime + 0.01, 0.2)
}

// one step of the solver: a short note whose pitch climbs with how much of the board is cleared,
// so a solve is heard rising toward the finish
export function playSolveStep(progress: number) {
  const c = audio()
  if (!c) return
  const d = Math.round(Math.max(0, Math.min(1, progress)) * (MAX_NOTES - 1))
  mallet(c, c.currentTime + 0.005, degree(d), 0.13, 0.18)
}

// the solver planting a flag: the flag knock, quieter, so a run of them doesn't drown the notes
export function playSolveFlag() {
  knock(520, 210, 0.25)
}

// a cleared board: the home chord climbed as an arpeggio, landing on the high do and ringing out
export function playWin() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.02
  ;[7, 9, 11].forEach((d, i) => mallet(c, t + i * 0.09, degree(d), 0.2, 0.35))
  mallet(c, t + 0.27, degree(14), 0.24, 1.1)
}
