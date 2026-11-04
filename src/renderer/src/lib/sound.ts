import type { AttentionKind } from '@shared/attention'
import { type SoundChoice, type SoundPreset, resolveSound, userSoundUrl } from '@shared/sounds'

// One context for every preset: Chromium caps how many can be open at once.
let ctx: AudioContext | null = null

function playPreset(p: SoundPreset, gain: number): void {
  ctx ??= new AudioContext()
  void ctx.resume()
  const t0 = ctx.currentTime + 0.01
  for (const n of p.notes) {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = p.wave
    osc.frequency.value = n.freq
    // Short attack, exponential decay: no clicks at the edges.
    env.gain.setValueAtTime(0.0001, t0 + n.start)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.3 * gain), t0 + n.start + 0.01)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.start + n.dur)
    osc.connect(env).connect(ctx.destination)
    osc.start(t0 + n.start)
    osc.stop(t0 + n.start + n.dur + 0.05)
  }
}

/** Play an event's sound choice at `volume` (0–100). Unknown presets and missing files play the event default. */
export function playSound(choice: SoundChoice, kind: AttentionKind, volume: number, files: string[]): void {
  const s = resolveSound(choice, kind, files)
  const gain = Math.min(100, Math.max(0, volume)) / 100
  if (!s || gain === 0) return
  if (s.kind === 'preset') return playPreset(s.preset, gain)
  const a = new Audio(userSoundUrl(s.name))
  a.volume = gain
  a.play().catch((e) => console.error('[sound] falhou', s.name, e))
}
