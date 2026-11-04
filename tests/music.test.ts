import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MUSIC,
  MUSIC_CATEGORIES,
  STATIONS,
  clampMusic,
  fillBrownNoise,
  musicReducer,
  musicView,
  stationOrigins,
  type MusicSettings,
  type MusicState
} from '../src/shared/music'
import { withDefaults } from '../src/shared/preferences'
import type { Preferences } from '../src/shared/types'

const on: MusicSettings = { enabled: true, stationId: 'box-lofi', volume: 0.5 }
const at = (status: MusicState['status'], stationId = 'box-lofi'): MusicState => ({ status, stationId })

/** Deterministic uniform [0, 1) generator (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const meanStep = (x: ArrayLike<number>): number => {
  let sum = 0
  for (let i = 1; i < x.length; i++) sum += Math.abs(x[i] - x[i - 1])
  return sum / (x.length - 1)
}

describe('music catalog', () => {
  it('categories in order Lofi, Ruído, Música, each with a station', () => {
    expect(MUSIC_CATEGORIES.map((c) => c.label)).toEqual(['Lofi', 'Ruído', 'Música'])
    for (const c of MUSIC_CATEGORIES) expect(STATIONS.filter((s) => s.category === c.id).length).toBeGreaterThan(0)
  })

  it('noise category offers brown noise', () => {
    expect(STATIONS.filter((s) => s.category === 'noise').map((s) => s.name)).toContain('Ruído marrom')
  })

  it('brown noise needs no network', () => {
    const brown = STATIONS.find((s) => s.name === 'Ruído marrom')!
    expect(brown.url).toBeNull()
  })

  it('streams use https', () => {
    const streams = STATIONS.filter((s) => s.url !== null)
    expect(streams.length).toBe(STATIONS.length - 1)
    for (const s of streams) expect(s.url).toMatch(/^https:\/\//)
  })

  it('csp media-src matches the catalog origins exactly', () => {
    const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8')
    const media = /media-src ([^;"]+)/.exec(html)?.[1].trim().split(/\s+/)
    // iaide-sound: = user sounds of the attention feature, served by main.
    expect(media?.sort()).toEqual(["'self'", 'iaide-sound:', ...stationOrigins()].sort())
    expect(stationOrigins()).toContain('https://ice1.somafm.com')
  })

  it('renderer sends no referrer to the stream hosts', () => {
    const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8')
    expect(html).toMatch(/<meta\s+name="referrer"\s+content="no-referrer"\s*\/?>/)
  })

  it('station ids are unique', () => {
    expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length)
  })
})

describe('music settings', () => {
  it('music defaults: visible, Box Lofi, volume 0.5', () => {
    expect(DEFAULT_MUSIC).toEqual({ enabled: true, stationId: 'box-lofi', volume: 0.5 })
    expect(STATIONS.find((s) => s.id === DEFAULT_MUSIC.stationId)?.name).toBe('Box Lofi')
    expect(clampMusic(undefined)).toEqual(DEFAULT_MUSIC)
  })

  it('clamps volume to 0..1, non-number to 0.5', () => {
    expect(clampMusic({ volume: 1.7 }).volume).toBe(1)
    expect(clampMusic({ volume: -0.2 }).volume).toBe(0)
    expect(clampMusic({ volume: 0.25 }).volume).toBe(0.25)
    expect(clampMusic({ volume: Number.NaN }).volume).toBe(0.5)
    expect(clampMusic({ volume: '0.8' as unknown as number }).volume).toBe(0.5)
  })

  it('older preferences get music defaults', () => {
    const old = { theme: 'midnight', terminalFontSize: 13 } as Partial<Preferences>
    expect(withDefaults(old).music).toEqual({ enabled: true, stationId: 'box-lofi', volume: 0.5 })
    expect(withDefaults({ music: { enabled: false, stationId: 'brown', volume: 0.2 } }).music).toEqual({ enabled: false, stationId: 'brown', volume: 0.2 })
    expect(withDefaults({ music: { volume: 3 } as MusicSettings }).music).toEqual({ enabled: true, stationId: 'box-lofi', volume: 1 })
  })

  it('unknown station falls back to Box Lofi', () => {
    expect(clampMusic({ stationId: 'gone' }).stationId).toBe('box-lofi')
    expect(clampMusic({ stationId: 'brown' }).stationId).toBe('brown')
  })
})

describe('music player state', () => {
  it('select plays the chosen station', () => {
    expect(musicReducer(at('idle'), { type: 'select', stationId: 'brown' })).toEqual({ status: 'loading', stationId: 'brown' })
    const st = musicReducer(at('playing'), { type: 'select', stationId: 'brown' })
    expect(st).toEqual({ status: 'loading', stationId: 'brown' })
    // The widget follows the station picked, even before the saved preference catches up.
    expect(musicView(on, st)).toMatchObject({ stationId: 'brown', name: 'Ruído marrom', label: 'Carregando…' })
  })

  it('selecting the playing station keeps playing', () => {
    // Same object back = the engine does not restart the stream (player.ts compares by identity).
    for (const status of ['playing', 'loading'] as const) {
      const st = at(status)
      expect(musicReducer(st, { type: 'select', stationId: 'box-lofi' })).toBe(st)
    }
  })

  it('pause shows paused', () => {
    const st = musicReducer(at('playing'), { type: 'pause' })
    expect(st).toEqual(at('paused'))
    expect(musicView(on, st)).toMatchObject({ name: 'Box Lofi', label: 'Pausado', active: false, error: false })
    // Pause with nothing playing (e.g. the player turned off at startup) keeps the idle view.
    expect(musicReducer(at('idle'), { type: 'pause' })).toEqual(at('idle'))
  })

  it('play resumes the current station from paused or idle', () => {
    expect(musicReducer(at('paused'), { type: 'select', stationId: 'box-lofi' })).toEqual(at('loading'))
    expect(musicReducer(at('idle'), { type: 'select', stationId: 'box-lofi' })).toEqual(at('loading'))
  })

  it('view while loading shows the station and Carregando…', () => {
    expect(musicView(on, at('loading'))).toMatchObject({ name: 'Box Lofi', label: 'Carregando…', active: true, error: false })
    expect(musicReducer(at('playing'), { type: 'waiting' })).toEqual(at('loading'))
  })

  it('view while playing shows the station and Tocando', () => {
    const st = musicReducer(at('loading'), { type: 'playing' })
    expect(st).toEqual(at('playing'))
    expect(musicView(on, st)).toMatchObject({ name: 'Box Lofi', label: 'Tocando', active: true, error: false })
  })

  it('idle view shows the category of the saved station', () => {
    expect(musicView({ ...on, stationId: 'soma-dronezone' }, at('idle'))).toMatchObject({ name: 'Drone Zone', label: 'Música', active: false })
    expect(musicView({ ...on, stationId: 'brown' }, at('idle'))).toMatchObject({ name: 'Ruído marrom', label: 'Ruído' })
  })

  it('error shows no connection', () => {
    const st = musicReducer(at('loading'), { type: 'error' })
    expect(st).toEqual(at('error'))
    expect(musicView(on, st)).toMatchObject({ name: 'Box Lofi', label: 'Sem conexão', active: false, error: true })
    expect(musicReducer(at('playing'), { type: 'error' })).toEqual(at('error'))
  })

  it('play retries after an error', () => {
    expect(musicReducer(at('error'), { type: 'select', stationId: 'box-lofi' })).toEqual(at('loading'))
  })

  it('late audio events are ignored while paused or idle', () => {
    for (const status of ['paused', 'idle'] as const) {
      for (const type of ['playing', 'waiting', 'error'] as const) expect(musicReducer(at(status), { type })).toEqual(at(status))
    }
  })

  it('disabled player has no view', () => {
    expect(musicView({ ...on, enabled: false }, at('playing'))).toBeNull()
  })
})

describe('brown noise', () => {
  const N = 88_200

  it('brown noise stays in range -1..1 and finite', () => {
    const out = new Float32Array(N)
    fillBrownNoise(out, seeded(1))
    for (const v of out) {
      expect(Number.isFinite(v)).toBe(true)
      expect(Math.abs(v)).toBeLessThanOrEqual(1)
    }
    expect(out.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeGreaterThan(0.1)
  })

  it('brown noise is low frequency: mean step under 1/10 of the white input', () => {
    const rand = seeded(7)
    const white: number[] = []
    const out = new Float32Array(N)
    fillBrownNoise(out, () => {
      const r = rand()
      white.push(r * 2 - 1)
      return r
    })
    expect(white.length).toBeGreaterThanOrEqual(N)
    expect(meanStep(out)).toBeLessThan(meanStep(white) / 10)
  })

  it('brown noise loops without a click: both ends within 0.001', () => {
    for (const seed of [1, 2, 3]) {
      const out = new Float32Array(N)
      fillBrownNoise(out, seeded(seed))
      expect(Math.abs(out[0])).toBeLessThanOrEqual(0.001)
      expect(Math.abs(out[N - 1])).toBeLessThanOrEqual(0.001)
    }
  })
})
