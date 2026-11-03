import clsx from 'clsx'
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { type PomodoroCommand, type PomodoroState, pomodoroView } from '@shared/pomodoro'
import { IconButton } from '../../components/ui'
import { call, useEvent } from '../../lib/api'
import { useStore } from '../../store'

/** Compact Pomodoro timer for the sidebar footer; the clock itself runs in the main process. */
export function PomodoroWidget(): ReactNode {
  const settings = useStore((s) => s.prefs?.pomodoro)
  const [state, setState] = useState<PomodoroState | null>(null)
  const [, setTick] = useState(0)

  useEffect(() => {
    call('pomodoro:get').then(setState)
  }, [])
  useEvent('pomodoro:state', setState)

  const running = state?.status === 'running'
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [running])

  // Read the clock at render time: a just-started phase must not show a stale `now`.
  const v = settings && state ? pomodoroView(state, settings, Date.now()) : null
  if (!v || !state) return null
  const send = (cmd: PomodoroCommand): void => {
    call('pomodoro:command', cmd).then(setState)
  }
  const focus = state.phase === 'focus'

  return (
    <div className="mb-1 flex items-center gap-2 rounded-[5px] px-2 py-1" aria-label="Pomodoro">
      <span className={clsx('size-1.5 shrink-0 rounded-full', focus ? 'bg-err' : 'bg-ok', running && 'pulse-wait')} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className={clsx('num text-[13px] font-medium', state.status === 'paused' ? 'text-ink-muted' : 'text-ink')}>{v.clock}</span>
          <span className="truncate text-2xs text-ink-faint">{v.label}</span>
        </div>
        <div className="mt-0.5 flex gap-0.5" title={`${v.completedFocus} de ${v.cycles} focos até a pausa longa`}>
          {Array.from({ length: v.cycles }, (_, i) => (
            <span key={i} className={clsx('h-0.5 w-2 rounded-full', i < v.completedFocus ? 'bg-err/80' : 'bg-line')} />
          ))}
        </div>
      </div>
      {state.status === 'running' ? (
        <IconButton label="Pausar" onClick={() => send('pause')}>
          <Pause size={13} />
        </IconButton>
      ) : (
        <IconButton label={state.status === 'paused' ? 'Retomar' : 'Iniciar'} onClick={() => send(state.status === 'paused' ? 'resume' : 'start')}>
          <Play size={13} />
        </IconButton>
      )}
      <IconButton label="Pular fase" onClick={() => send('skip')}>
        <SkipForward size={13} />
      </IconButton>
      <IconButton label="Resetar" onClick={() => send('reset')}>
        <RotateCcw size={12} />
      </IconButton>
    </div>
  )
}
