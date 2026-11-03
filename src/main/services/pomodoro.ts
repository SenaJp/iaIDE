import {
  applyCommand,
  elapse,
  initialPomodoro,
  sanitizeState,
  type PomodoroCommand,
  type PomodoroPhase,
  type PomodoroSettings,
  type PomodoroState
} from '@shared/pomodoro'

export interface PomodoroDeps {
  now: () => number
  settings: () => PomodoroSettings
  load: () => unknown
  save: (state: PomodoroState) => void
  notify: (title: string, body: string, silent: boolean) => void
  broadcast: (state: PomodoroState) => void
}

/** Owns the Pomodoro clock in the main process, where timers keep running with the window in the background. */
export class PomodoroService {
  private st: PomodoroState
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private d: PomodoroDeps) {
    // A phase that ended while the app was closed is completed without a late notification.
    const restored = elapse(sanitizeState(d.load()), d.settings(), d.now()).state
    this.st = d.settings().enabled ? restored : initialPomodoro()
    d.save(this.st)
    this.schedule()
  }

  get state(): PomodoroState {
    return this.st
  }

  command(cmd: PomodoroCommand): PomodoroState {
    this.set(applyCommand(this.st, cmd, this.d.settings(), this.d.now()))
    return this.st
  }

  /** Durations may have changed (the idle clock shows them); disabling stops the timer. */
  settingsChanged(): void {
    if (!this.d.settings().enabled) this.set(initialPomodoro())
    else this.d.broadcast(this.st)
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private set(next: PomodoroState): void {
    this.st = next
    this.d.save(next)
    this.d.broadcast(next)
    this.schedule()
  }

  private schedule(): void {
    this.dispose()
    if (this.st.status !== 'running' || this.st.endsAt === null) return
    this.timer = setTimeout(() => this.tick(), Math.max(0, this.st.endsAt - this.d.now()))
  }

  private tick(): void {
    const s = this.d.settings()
    const { state, finished } = elapse(this.st, s, this.d.now())
    if (finished) this.announce(finished, state.phase, s)
    if (state !== this.st) this.set(state)
    else this.schedule()
  }

  private announce(ended: PomodoroPhase, next: PomodoroPhase, s: PomodoroSettings): void {
    if (ended === 'focus') {
      const body = next === 'longBreak' ? `Hora da pausa longa: ${s.longBreakMin} min` : `Hora da pausa: ${s.shortBreakMin} min`
      this.d.notify('Foco concluído 🍅', body, !s.sound)
    } else {
      this.d.notify('Pausa encerrada', `Hora de focar: ${s.focusMin} min`, !s.sound)
    }
  }
}
