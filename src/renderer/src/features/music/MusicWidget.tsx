import clsx from 'clsx'
import { Check, Headphones, Pause, Play, Volume2 } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { MUSIC_CATEGORIES, STATIONS, musicView } from '@shared/music'
import { IconButton } from '../../components/ui'
import { pause, play, setVolume, usePlayer } from '../../lib/player'
import { useStore } from '../../store'
import { savePrefs } from '../settings/PreferencesView'

/** Save the volume once the slider rests, so saving never drags the live volume back. */
const VOLUME_SAVE_MS = 300

/** Audio-only player in the sidebar footer: station, status, play/pause; the list and volume open above it. */
export function MusicWidget(): ReactNode {
  const music = useStore((s) => s.prefs.music)
  const state = usePlayer()
  const [open, setOpen] = useState(false)
  const [vol, setVol] = useState(music.volume)
  const ref = useRef<HTMLDivElement>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setVolume(music.volume)
    setVol(music.volume)
  }, [music.volume])

  useEffect(() => {
    if (!music.enabled) pause()
  }, [music.enabled])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const v = musicView(music, state)
  if (!v) return null

  const save = (patch: Partial<typeof music>): void => {
    const prefs = useStore.getState().prefs
    void savePrefs({ ...prefs, music: { ...prefs.music, ...patch } })
  }
  const pick = (stationId: string): void => {
    play(stationId)
    if (stationId !== music.stationId) save({ stationId })
  }
  const changeVolume = (next: number): void => {
    setVol(next)
    setVolume(next)
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => save({ volume: next }), VOLUME_SAVE_MS)
  }

  return (
    <div ref={ref} className="relative mb-1" aria-label="Música">
      <div className="flex items-center gap-2 rounded-[5px] px-2 py-1">
        <Headphones size={13} className={clsx('shrink-0', v.error ? 'text-err' : v.active ? 'text-run' : 'text-ink-faint', state.status === 'loading' && 'pulse-wait')} />
        <button className="min-w-0 flex-1 text-left" aria-label="Escolher estação" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="block truncate text-[12.5px] text-ink">{v.name}</span>
          <span className={clsx('block truncate text-2xs', v.error ? 'text-err' : 'text-ink-faint')}>{v.label}</span>
        </button>
        {v.active ? (
          <IconButton label="Pausar música" onClick={pause}>
            <Pause size={13} />
          </IconButton>
        ) : (
          <IconButton label="Tocar música" onClick={() => play(v.stationId)}>
            <Play size={13} />
          </IconButton>
        )}
      </div>

      {open && (
        <div className="absolute right-0 bottom-full left-0 z-40 mb-1 rounded-[6px] border border-line bg-popover p-1.5 shadow-lg shadow-black/30">
          <div className="max-h-[50vh] overflow-y-auto">
            {MUSIC_CATEGORIES.map((c) => (
              <div key={c.id} className="mb-1">
                <div className="px-2 pt-1 pb-0.5 text-2xs font-medium text-ink-faint">{c.label}</div>
                {STATIONS.filter((s) => s.category === c.id).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => pick(s.id)}
                    className={clsx('flex w-full items-center gap-2 rounded-[4px] px-2 py-1 text-left hover:bg-raised', s.id === v.stationId && 'bg-raised/60')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] text-ink">{s.name}</span>
                      <span className="block truncate text-2xs text-ink-faint">{s.genre}</span>
                    </span>
                    {s.id === v.stationId && <Check size={12} className="shrink-0 text-ink-muted" />}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 border-t border-line-soft px-2 pt-2 pb-1">
            <Volume2 size={13} className="shrink-0 text-ink-faint" />
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={vol}
              onChange={(e) => changeVolume(Number(e.target.value))}
              className="min-w-0 flex-1 accent-[var(--color-focus)]"
            />
            <span className="num w-8 text-right text-2xs text-ink-faint">{Math.round(vol * 100)}%</span>
          </label>
        </div>
      )}
    </div>
  )
}
