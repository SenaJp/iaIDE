import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SOUNDS,
  MAX_SOUND_BYTES,
  SOUND_EXTENSIONS,
  SOUND_PRESETS,
  clampSounds,
  dropSoundFile,
  isSoundName,
  resolveSound,
  shownChoice,
  soundOptions,
  userSoundUrl
} from '../src/shared/sounds'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import type { Preferences } from '../src/shared/types'

const FILE = 'meu-som-0a1b2c3d.mp3'

describe('sound choices', () => {
  it('options list none presets and files', () => {
    expect(SOUND_PRESETS.map((p) => p.id)).toEqual(['chime', 'soft', 'ping', 'pop', 'bell'])
    for (const p of SOUND_PRESETS) {
      expect(p.label.length).toBeGreaterThan(0)
      expect(p.notes.length).toBeGreaterThan(0)
    }
    const opts = soundOptions([FILE, 'Outro_toque-ffffffff.aiff'])
    expect(opts.map((o) => o.value)).toEqual([
      'none',
      'preset:chime',
      'preset:soft',
      'preset:ping',
      'preset:pop',
      'preset:bell',
      `file:${FILE}`,
      'file:Outro_toque-ffffffff.aiff'
    ])
    expect(opts[0].label).toBe('Nenhum')
    expect(opts.slice(1, 6).map((o) => o.label)).toEqual(SOUND_PRESETS.map((p) => p.label))
    expect(opts.slice(6).map((o) => o.label)).toEqual(['meu-som', 'Outro_toque'])
    expect(soundOptions([])).toHaveLength(6)
  })

  it('accepts mp3, wav, ogg, m4a, aac and aiff up to 5 MB', () => {
    expect(SOUND_EXTENSIONS).toEqual(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'aiff'])
    expect(MAX_SOUND_BYTES).toBe(5 * 1024 * 1024)
    for (const ext of SOUND_EXTENSIONS) expect(isSoundName(`som-0a1b2c3d.${ext}`), ext).toBe(true)
    for (const bad of ['som.flac', 'som.mp3.txt', '../som.mp3', 'a/b.mp3', 'a\\b.mp3', 'mp3', '.mp3', '', 'som..mp3']) {
      expect(isSoundName(bad), bad).toBe(false)
    }
    expect(userSoundUrl('meu som.mp3')).toBe('iaide-sound://user/meu%20som.mp3')
  })

  it('unknown choice falls back to the default', () => {
    expect(resolveSound('preset:ping', 'attention', [])).toEqual({ kind: 'preset', preset: SOUND_PRESETS[2] })
    expect(resolveSound(`file:${FILE}`, 'stop', [FILE])).toEqual({ kind: 'file', name: FILE })
    expect(resolveSound('none', 'attention', [])).toBeNull()
    const chime = { kind: 'preset', preset: SOUND_PRESETS.find((p) => p.id === 'chime') }
    const soft = { kind: 'preset', preset: SOUND_PRESETS.find((p) => p.id === 'soft') }
    expect(resolveSound('preset:trompete', 'attention', [])).toEqual(chime)
    expect(resolveSound('preset:trompete', 'stop', [])).toEqual(soft)
    // The file is gone from the profile.
    expect(resolveSound(`file:${FILE}`, 'attention', [])).toEqual(chime)
    expect(resolveSound(`file:${FILE}`, 'stop', ['outro-0a1b2c3d.wav'])).toEqual(soft)
    expect(resolveSound('file:../x.mp3', 'stop', ['../x.mp3'])).toEqual(soft)
    expect(resolveSound('lixo', 'attention', [])).toEqual(chime)
  })

  it('select shows the saved choice or the event default', () => {
    expect(shownChoice('preset:ping', 'attention', [])).toBe('preset:ping')
    expect(shownChoice('none', 'stop', [])).toBe('none')
    expect(shownChoice(`file:${FILE}`, 'stop', [FILE])).toBe(`file:${FILE}`)
    expect(shownChoice(`file:${FILE}`, 'stop', [])).toBe('preset:soft')
    expect(shownChoice('preset:trompete', 'attention', [])).toBe('preset:chime')
  })

  it('removing a file resets the events that used it', () => {
    const s = { attention: `file:${FILE}`, stop: `file:${FILE}`, volume: 40 }
    expect(dropSoundFile(s, FILE)).toEqual({ attention: 'preset:chime', stop: 'preset:soft', volume: 40 })
    const other = { attention: 'preset:ping', stop: `file:${FILE}`, volume: 40 }
    expect(dropSoundFile(other, 'outro-0a1b2c3d.wav')).toEqual(other)
    expect(dropSoundFile(other, FILE)).toEqual({ attention: 'preset:ping', stop: 'preset:soft', volume: 40 })
  })

  it('volume clamps to 0–100, rounded', () => {
    expect(clampSounds({ volume: 140 }).volume).toBe(100)
    expect(clampSounds({ volume: -5 }).volume).toBe(0)
    expect(clampSounds({ volume: 33.6 }).volume).toBe(34)
    expect(clampSounds({ volume: 0 }).volume).toBe(0)
    expect(clampSounds({ volume: Number.NaN }).volume).toBe(70)
    expect(clampSounds({ volume: '50' as never }).volume).toBe(70)
  })

  it('clamp fills defaults, keeps valid choices and resets invalid ones', () => {
    expect(DEFAULT_SOUNDS).toEqual({ attention: 'preset:chime', stop: 'preset:soft', volume: 70 })
    expect(clampSounds(undefined)).toEqual(DEFAULT_SOUNDS)
    expect(clampSounds({ attention: 'none', stop: `file:${FILE}`, volume: 20 })).toEqual({ attention: 'none', stop: `file:${FILE}`, volume: 20 })
    expect(clampSounds({ attention: 'preset:bell' })).toEqual({ ...DEFAULT_SOUNDS, attention: 'preset:bell' })
    expect(clampSounds({ attention: 'preset:trompete', stop: 'file:../x.mp3' })).toEqual(DEFAULT_SOUNDS)
    expect(clampSounds({ attention: 42 as never, stop: null as never })).toEqual(DEFAULT_SOUNDS)
  })
})

describe('notification preferences', () => {
  it('notification defaults', () => {
    expect(DEFAULT_PREFERENCES.notifications).toEqual({
      onAttention: true,
      onStop: true,
      enabled: true,
      sound: true,
      whenFocused: false,
      dockBadge: true,
      dockBounce: true,
      toasts: true,
      center: true,
      appSound: true,
      sounds: { attention: 'preset:chime', stop: 'preset:soft', volume: 70 }
    })
    expect(withDefaults(null).notifications).toEqual(DEFAULT_PREFERENCES.notifications)
  })

  it('old prefs get the new fields and keep saved values', () => {
    const old = { notifications: { enabled: false, onAttention: true, onStop: false, sound: false, whenFocused: true } } as Partial<Preferences>
    expect(withDefaults(old).notifications).toEqual({
      enabled: false,
      onAttention: true,
      onStop: false,
      sound: false,
      whenFocused: true,
      dockBadge: true,
      dockBounce: true,
      toasts: true,
      center: true,
      appSound: true,
      sounds: DEFAULT_SOUNDS
    })
    const partial = { notifications: { toasts: false, appSound: false, sounds: { stop: 'none', volume: 250 } } } as unknown as Partial<Preferences>
    expect(withDefaults(partial).notifications).toMatchObject({
      enabled: true,
      toasts: false,
      center: true,
      appSound: false,
      sounds: { attention: 'preset:chime', stop: 'none', volume: 100 }
    })
  })
})
