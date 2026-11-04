export type MusicCategory = 'lofi' | 'noise' | 'music'

export const MUSIC_CATEGORIES: { id: MusicCategory; label: string }[] = [
  { id: 'lofi', label: 'Lofi' },
  { id: 'noise', label: 'Ruído' },
  { id: 'music', label: 'Música' }
]

export interface Station {
  id: string
  name: string
  category: MusicCategory
  /** Short genre line under the name in the station list. */
  genre: string
  /** Live stream; `null` = brown noise generated in the app. */
  url: string | null
}

// Each origin must also be in `media-src` of src/renderer/index.html (tests/music.test.ts checks it).
export const STATIONS: Station[] = [
  { id: 'box-lofi', name: 'Box Lofi', category: 'lofi', genre: 'lofi hip-hop', url: 'https://boxradio-edge-00.streamafrica.net/lofi' },
  { id: 'laut-lofi', name: 'laut.fm Lofi', category: 'lofi', genre: 'lofi', url: 'https://lofi.stream.laut.fm/lofi' },
  { id: 'soma-fluid', name: 'Fluid', category: 'lofi', genre: 'hip-hop instrumental · SomaFM', url: 'https://ice1.somafm.com/fluid-128-mp3' },
  { id: 'brown', name: 'Ruído marrom', category: 'noise', genre: 'gerado no app, sem internet', url: null },
  { id: 'soma-groovesalad', name: 'Groove Salad', category: 'music', genre: 'downtempo · SomaFM', url: 'https://ice1.somafm.com/groovesalad-128-mp3' },
  { id: 'soma-dronezone', name: 'Drone Zone', category: 'music', genre: 'ambient · SomaFM', url: 'https://ice1.somafm.com/dronezone-128-mp3' },
  { id: 'soma-sonicuniverse', name: 'Sonic Universe', category: 'music', genre: 'jazz · SomaFM', url: 'https://ice1.somafm.com/sonicuniverse-128-mp3' },
  { id: 'soma-secretagent', name: 'Secret Agent', category: 'music', genre: 'lounge · SomaFM', url: 'https://ice1.somafm.com/secretagent-128-mp3' },
  { id: 'soma-defcon', name: 'DEF CON Radio', category: 'music', genre: 'eletrônica · SomaFM', url: 'https://ice1.somafm.com/defcon-128-mp3' },
  { id: 'rp-mellow', name: 'Radio Paradise Mellow', category: 'music', genre: 'suave · Radio Paradise', url: 'https://stream.radioparadise.com/mellow-128' },
  { id: 'rp-eclectic', name: 'Radio Paradise', category: 'music', genre: 'eclética · Radio Paradise', url: 'https://stream.radioparadise.com/eclectic-128' }
]

export interface MusicSettings {
  /** Show the player in the sidebar footer. */
  enabled: boolean
  stationId: string
  /** 0..1 */
  volume: number
}

export const DEFAULT_MUSIC: MusicSettings = { enabled: true, stationId: 'box-lofi', volume: 0.5 }

export function stationById(id: string | undefined): Station | undefined {
  return STATIONS.find((s) => s.id === id)
}

/** Fill missing fields with defaults, drop unknown stations and bound the volume to 0..1. */
export function clampMusic(p: Partial<MusicSettings> | undefined): MusicSettings {
  const d = DEFAULT_MUSIC
  const v = p?.volume
  return {
    enabled: typeof p?.enabled === 'boolean' ? p.enabled : d.enabled,
    stationId: stationById(p?.stationId) ? p!.stationId! : d.stationId,
    volume: typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d.volume
  }
}

/** Origins of the stream stations, for the renderer CSP `media-src`. */
export function stationOrigins(): string[] {
  return [...new Set(STATIONS.flatMap((s) => (s.url ? [new URL(s.url).origin] : [])))]
}

export type MusicStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

export interface MusicState {
  status: MusicStatus
  stationId: string
}

/** `select` = the user picks a station or presses Play; the rest are reported by the audio output. */
export type MusicEvent = { type: 'select'; stationId: string } | { type: 'pause' } | { type: 'playing' } | { type: 'waiting' } | { type: 'error' }

export function musicReducer(st: MusicState, ev: MusicEvent): MusicState {
  const live = st.status === 'loading' || st.status === 'playing'
  switch (ev.type) {
    case 'select':
      return live && ev.stationId === st.stationId ? st : { status: 'loading', stationId: ev.stationId }
    case 'pause':
      return st.status === 'idle' ? st : { ...st, status: 'paused' }
    // Audio events only count while the user wants sound: a late one after Pause is noise.
    case 'playing':
      return live ? { ...st, status: 'playing' } : st
    case 'waiting':
      return st.status === 'playing' ? { ...st, status: 'loading' } : st
    case 'error':
      return live ? { ...st, status: 'error' } : st
  }
}

const STATUS_LABEL: Record<Exclude<MusicStatus, 'idle'>, string> = {
  loading: 'Carregando…',
  playing: 'Tocando',
  paused: 'Pausado',
  error: 'Sem conexão'
}

export interface MusicView {
  stationId: string
  name: string
  label: string
  /** Sound is on or coming: show Pause. */
  active: boolean
  error: boolean
}

/** What the sidebar widget shows; `null` hides it. Idle (app just opened) shows the saved station. */
export function musicView(settings: MusicSettings, st: MusicState): MusicView | null {
  if (!settings.enabled) return null
  const station = stationById(st.status === 'idle' ? settings.stationId : st.stationId) ?? stationById(DEFAULT_MUSIC.stationId)!
  const label = st.status === 'idle' ? MUSIC_CATEGORIES.find((c) => c.id === station.category)!.label : STATUS_LABEL[st.status]
  return { stationId: station.id, name: station.name, label, active: st.status === 'loading' || st.status === 'playing', error: st.status === 'error' }
}

/**
 * Brown noise: leaky-integrated white noise, pinned to 0 at both ends so the buffer loops without a
 * click, then scaled to a 0.9 peak. `rand` returns uniform [0, 1).
 */
export function fillBrownNoise(out: Float32Array, rand: () => number): void {
  const n = out.length
  let last = 0
  for (let i = 0; i < n; i++) {
    last = (last + 0.02 * (rand() * 2 - 1)) / 1.02
    out[i] = last
  }
  // Subtract the line between the ends (a Brownian bridge): still brown, but starts and ends at 0.
  const a = out[0]
  const b = out[n - 1]
  let peak = 0
  for (let i = 0; i < n; i++) {
    out[i] -= a + ((b - a) * i) / Math.max(1, n - 1)
    peak = Math.max(peak, Math.abs(out[i]))
  }
  if (peak > 0) for (let i = 0; i < n; i++) out[i] *= 0.9 / peak
}
