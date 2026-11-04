import { create } from 'zustand'
import { DEFAULT_MUSIC, type MusicEvent, type MusicState, fillBrownNoise, musicReducer, stationById } from '@shared/music'

/**
 * Background audio for the whole window. Module state, not a component: the sound keeps going
 * while views change. Streams play through one <audio> element; brown noise is generated with Web Audio.
 */
export const usePlayer = create<MusicState>(() => ({ status: 'idle', stationId: DEFAULT_MUSIC.stationId }))

const BROWN_SECONDS = 20

let audio: HTMLAudioElement | null = null
let ctx: AudioContext | null = null
let gain: GainNode | null = null
let noise: AudioBuffer | null = null
let source: AudioBufferSourceNode | null = null
let volume = DEFAULT_MUSIC.volume

function dispatch(ev: MusicEvent): void {
  usePlayer.setState(musicReducer(usePlayer.getState(), ev), true)
}

function stream(): HTMLAudioElement {
  if (audio) return audio
  const a = new Audio()
  a.preload = 'none'
  a.addEventListener('playing', () => dispatch({ type: 'playing' }))
  a.addEventListener('waiting', () => dispatch({ type: 'waiting' }))
  a.addEventListener('error', () => {
    console.error('[music] stream falhou', a.currentSrc, a.error?.code, a.error?.message)
    dispatch({ type: 'error' })
  })
  audio = a
  return a
}

function startBrown(): void {
  ctx ??= new AudioContext()
  if (!gain) {
    gain = ctx.createGain()
    gain.connect(ctx.destination)
  }
  gain.gain.value = volume
  if (!noise) {
    noise = ctx.createBuffer(2, ctx.sampleRate * BROWN_SECONDS, ctx.sampleRate)
    for (let ch = 0; ch < noise.numberOfChannels; ch++) fillBrownNoise(noise.getChannelData(ch), Math.random)
  }
  source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  source.connect(gain)
  source.start()
  void ctx.resume()
  dispatch({ type: 'playing' })
}

function stopAll(): void {
  if (audio) {
    // A live stream cannot resume where it paused: drop the connection, Play reconnects.
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  if (source) {
    source.stop()
    source.disconnect()
    source = null
  }
}

/** Play `stationId`, switching from whatever plays now; a no-op when it already plays. */
export function play(stationId: string): void {
  const prev = usePlayer.getState()
  dispatch({ type: 'select', stationId })
  if (usePlayer.getState() === prev) return
  stopAll()
  const station = stationById(stationId)
  if (!station) return
  if (station.url === null) {
    startBrown()
    return
  }
  const a = stream()
  a.volume = volume
  a.src = station.url
  a.play().catch((e: unknown) => {
    // AbortError = paused or switched before the stream started: not a failure.
    if ((e as Error).name !== 'AbortError') dispatch({ type: 'error' })
  })
}

export function pause(): void {
  dispatch({ type: 'pause' })
  stopAll()
}

export function setVolume(v: number): void {
  volume = v
  if (audio) audio.volume = v
  if (gain) gain.gain.value = v
}
