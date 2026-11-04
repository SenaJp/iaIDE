// Sound played by the app for each attention event: a synthesized preset or a file the user imported.
import type { AttentionKind } from './attention'

/** `'none'`, `'preset:<id>'` or `'file:<name in userData/sounds>'`. */
export type SoundChoice = string

export interface SoundPrefs {
  attention: SoundChoice
  stop: SoundChoice
  /** 0–100 %. */
  volume: number
}

export interface SoundNote {
  /** Hz. */
  freq: number
  /** Seconds from the start of the sound. */
  start: number
  /** Seconds. */
  dur: number
}

/** Played with WebAudio: one oscillator per note, so no asset ships with the app. */
export interface SoundPreset {
  id: string
  label: string
  wave: 'sine' | 'triangle' | 'square' | 'sawtooth'
  notes: SoundNote[]
}

export const SOUND_PRESETS: SoundPreset[] = [
  {
    id: 'chime',
    label: 'Carrilhão',
    wave: 'sine',
    notes: [
      { freq: 880, start: 0, dur: 0.35 },
      { freq: 1318.5, start: 0.12, dur: 0.5 }
    ]
  },
  {
    id: 'soft',
    label: 'Suave',
    wave: 'triangle',
    notes: [
      { freq: 523.25, start: 0, dur: 0.3 },
      { freq: 392, start: 0.15, dur: 0.45 }
    ]
  },
  { id: 'ping', label: 'Ping', wave: 'sine', notes: [{ freq: 1760, start: 0, dur: 0.25 }] },
  { id: 'pop', label: 'Estalo', wave: 'square', notes: [{ freq: 330, start: 0, dur: 0.08 }] },
  {
    id: 'bell',
    label: 'Sino',
    wave: 'sine',
    notes: [
      { freq: 659.25, start: 0, dur: 0.9 },
      { freq: 1318.5, start: 0, dur: 0.6 },
      { freq: 1975.5, start: 0, dur: 0.35 }
    ]
  }
]

export const DEFAULT_SOUNDS: SoundPrefs = { attention: 'preset:chime', stop: 'preset:soft', volume: 70 }

export const SOUND_SCHEME = 'iaide-sound'
export const SOUND_EXTENSIONS = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'aiff']
export const MAX_SOUND_BYTES = 5 * 1024 * 1024

/** A bare file name we are willing to serve: no separators, no `..`, a sound extension. */
export function isSoundName(name: unknown): name is string {
  return typeof name === 'string' && !name.includes('..') && /^[a-z0-9][a-z0-9._-]*\.(mp3|wav|ogg|m4a|aac|aiff)$/i.test(name)
}

const presetById = (id: string): SoundPreset | undefined => SOUND_PRESETS.find((p) => p.id === id)

/** Imported files are stored as `<name>-<hash8>.<ext>`; the label is `<name>`. */
const fileLabel = (name: string): string => name.replace(/\.[a-z0-9]+$/i, '').replace(/-[0-9a-f]{8}$/, '')

/** Select options for one event: Nenhum, the presets, then the imported files. */
export function soundOptions(files: string[]): { value: SoundChoice; label: string }[] {
  return [
    { value: 'none', label: 'Nenhum' },
    ...SOUND_PRESETS.map((p) => ({ value: `preset:${p.id}`, label: p.label })),
    ...files.filter(isSoundName).map((f) => ({ value: `file:${f}`, label: fileLabel(f) }))
  ]
}

export type ResolvedSound = { kind: 'preset'; preset: SoundPreset } | { kind: 'file'; name: string }

const defaultPreset = (kind: AttentionKind): ResolvedSound => ({
  kind: 'preset',
  preset: presetById(DEFAULT_SOUNDS[kind].slice('preset:'.length))!
})

/** What to play for a choice; null = none. An unknown preset or a file no longer in `files` plays the event's default. */
export function resolveSound(choice: SoundChoice, kind: AttentionKind, files: string[]): ResolvedSound | null {
  if (choice === 'none') return null
  if (choice.startsWith('preset:')) {
    const preset = presetById(choice.slice('preset:'.length))
    if (preset) return { kind: 'preset', preset }
  }
  if (choice.startsWith('file:')) {
    const name = choice.slice('file:'.length)
    if (isSoundName(name) && files.includes(name)) return { kind: 'file', name }
  }
  return defaultPreset(kind)
}

/** The option a select shows for a saved choice: itself when listed, otherwise the event default. */
export function shownChoice(choice: SoundChoice, kind: AttentionKind, files: string[]): SoundChoice {
  return soundOptions(files).some((o) => o.value === choice) ? choice : DEFAULT_SOUNDS[kind]
}

/** After a file is removed: the events that used it go back to their default. */
export function dropSoundFile(s: SoundPrefs, name: string): SoundPrefs {
  const used = (c: SoundChoice): boolean => c === `file:${name}`
  return { ...s, attention: used(s.attention) ? DEFAULT_SOUNDS.attention : s.attention, stop: used(s.stop) ? DEFAULT_SOUNDS.stop : s.stop }
}

function validChoice(v: unknown): v is SoundChoice {
  if (v === 'none') return true
  if (typeof v !== 'string') return false
  if (v.startsWith('preset:')) return presetById(v.slice('preset:'.length)) !== undefined
  return v.startsWith('file:') && isSoundName(v.slice('file:'.length))
}

/** Fill missing fields, reset malformed choices to the default and bound the volume to 0–100, rounded. */
export function clampSounds(s: Partial<SoundPrefs> | undefined): SoundPrefs {
  const d = DEFAULT_SOUNDS
  const v = s?.volume
  return {
    attention: validChoice(s?.attention) ? s.attention : d.attention,
    stop: validChoice(s?.stop) ? s.stop : d.stop,
    volume: Math.min(100, Math.max(0, typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : d.volume))
  }
}

export function userSoundUrl(name: string): string {
  return `${SOUND_SCHEME}://user/${encodeURIComponent(name)}`
}
