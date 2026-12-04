// Tiny synthesized sounds, no audio files.
let ctx: AudioContext | null = null
export let soundOn = true
export function setSound(v: boolean) { soundOn = v }

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', gain = 0.04) {
  if (!soundOn) return
  try {
    ctx = ctx ?? new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(gain, ctx.currentTime + start)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur)
    o.connect(g).connect(ctx.destination)
    o.start(ctx.currentTime + start)
    o.stop(ctx.currentTime + start + dur + 0.02)
  } catch { /* audio blocked */ }
}

export const sfx = {
  step: () => { tone(660, 0, 0.08); tone(990, 0.07, 0.12) },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.18)) },
  error: () => tone(140, 0, 0.12, 'sawtooth', 0.03),
  star: (i: number) => tone(880 + i * 220, 0, 0.14, 'triangle', 0.06)
}
