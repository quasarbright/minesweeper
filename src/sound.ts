// Every sound is synthesized here with Web Audio, one short recipe each, one gesture each:
//   flag    a falling wooden knock (planting it); unflag is the same knock rising (pulling it out)
//   reveal  one cell: C. Several at once without a clearing: a chord up from C, a note per cell
//           (C E G C E ...), all together
//   wave    a clearing climbs the C major scale from C, one note per ring as it opens
//   win     the chord rolled up to the high C, ringing out
//   mine    one boom: noise closing from bright to dull over a dropping thump

import {RevealSound, waveNotes} from "./model/soundPlan";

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

// Notes, the way 2048 does its merges: a plucked bell (a round triangle that rings, with a short
// square edge on the attack), and every note that sounds at the same moment forms one chord.
// Every reveal starts from C: chords stack C E G C ..., clearings climb C D E F ...
const C4 = 261.63 // low notes are hard to hear on laptop and phone speakers
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const CHORD = [0, 4, 7]
const semis = (ladder: number[], k: number) => 12 * Math.floor(k / ladder.length) + ladder[k % ladder.length]
const freqOf = (semitones: number) => C4 * Math.pow(2, semitones / 12)
const chordFreq = (step: number) => freqOf(semis(CHORD, step))
const scaleFreq = (degree: number) => freqOf(semis(MAJOR, degree))

function tone(c: AudioContext, t: number, freq: number, type: OscillatorType, gain: number, dur: number, hold = 0) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005)
  if (hold) g.gain.setValueAtTime(gain, t + 0.005 + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master!)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function bell(c: AudioContext, t: number, freq: number, gain: number, dur = 0.5) {
  tone(c, t, freq, 'triangle', gain, dur, 0.06)
  tone(c, t, freq * 2, 'triangle', gain * 0.35, dur * 0.7, 0.04)
  tone(c, t, freq, 'square', gain * 0.25, 0.05)
}

// several notes at once: one chord, not much louder than one note
function chord(c: AudioContext, t: number, freqs: number[], dur = 0.5) {
  const g = 0.3 / Math.sqrt(freqs.length)
  freqs.forEach(f => bell(c, t, f, g, dur))
}

export function playReveal(sound: RevealSound) {
  if (sound.kind === 'none') return
  const c = audio()
  if (!c) return
  const t0 = c.currentTime + 0.01
  if (sound.kind === 'chord') {
    chord(c, t0, sound.steps.map(chordFreq))
    return
  }
  // a clearing: C D E ... one note per ring as it opens, from C every time
  const biggest = Math.max(...sound.rings)
  for (const {ring, degree} of waveNotes(sound.rings)) {
    const weight = 0.55 + 0.45 * Math.sqrt(sound.rings[ring] / biggest)
    bell(c, t0 + (ring * sound.stepMs) / 1000, scaleFreq(degree), 0.2 * weight, 0.35)
  }
}

// the solver planting a flag: the flag knock, quieter, so a run of them doesn't drown the notes
export function playSolveFlag() {
  knock(520, 210, 0.25)
}

// a cleared board: the C major chord rolled upward to the high C, which rings out
export function playWin() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.02
  ;[3, 4, 5].forEach((step, i) => bell(c, t + i * 0.08, chordFreq(step), 0.22, 0.3))
  bell(c, t + 0.24, chordFreq(6), 0.26, 1.1)
}

// hitting a mine: one boom. A burst of noise whose low-pass closes from bright to dull as it
// fades, with a low thump under it that drops in pitch.
export function playExplosion() {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  const dur = 1.3
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = c.createBufferSource()
  noise.buffer = buf
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(3200, t)
  lp.frequency.exponentialRampToValueAtTime(140, t + 0.9)
  noise.connect(lp).connect(env(c, t, 0.6, 0.006, dur - 0.05))
  noise.start(t)
  noise.stop(t + dur)
  const thump = c.createOscillator()
  thump.type = 'sine'
  thump.frequency.setValueAtTime(110, t)
  thump.frequency.exponentialRampToValueAtTime(38, t + 0.5)
  thump.connect(env(c, t, 0.6, 0.004, 0.6))
  thump.start(t)
  thump.stop(t + 0.7)
}
