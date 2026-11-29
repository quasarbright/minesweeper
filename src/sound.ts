// Every sound is synthesized here with Web Audio, one short recipe each, one gesture each:
//   flag    a falling wooden knock (planting it); unflag is the same knock rising (pulling it out)
//   reveal  a short dry tap
//   wave    a run of soft mallet notes climbing a pentatonic scale, one per ring of the clearing,
//           timed to land as each ring opens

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

// major pentatonic steps, in semitones above the root
const PENTATONIC = [0, 2, 4, 7, 9]

// ringSizes[i] is how many cells open in ring i; stepMs is the time between rings
export function playWave(ringSizes: number[], stepMs: number) {
  const c = audio()
  if (!c) return
  const rings = ringSizes.length
  // climb at most an octave and a half, however many rings there are
  const steps = Math.min(rings, 8)
  const biggest = Math.max(...ringSizes)
  const t0 = c.currentTime + 0.01
  // one note per ring, but never closer together than 28ms so a fast wave still sounds like notes
  const every = Math.max(1, Math.round(28 / stepMs))
  for (let i = 0; i < rings; i += every) {
    const pos = rings === 1 ? 0 : Math.round((i / (rings - 1)) * steps)
    const semis = PENTATONIC[pos % 5] + 12 * Math.floor(pos / 5)
    const freq = 523.25 * Math.pow(2, semis / 12) // from C5
    const t = t0 + (i * stepMs) / 1000
    // louder where more of the board opens, and tailing off at the end
    const weight = 0.45 + 0.55 * Math.sqrt(ringSizes[i] / biggest)
    const peak = 0.22 * weight
    // a mallet: sine plus a quieter octave that dies faster
    const g = env(c, t, peak, 0.004, 0.32)
    const osc = c.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    osc.connect(g)
    osc.start(t)
    osc.stop(t + 0.4)
    const g2 = env(c, t, peak * 0.35, 0.003, 0.09)
    const osc2 = c.createOscillator()
    osc2.type = 'sine'
    osc2.frequency.value = freq * 2
    osc2.connect(g2)
    osc2.start(t)
    osc2.stop(t + 0.15)
  }
}
