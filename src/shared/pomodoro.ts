export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak'
export type PomodoroStatus = 'idle' | 'running' | 'paused'
export type PomodoroCommand = 'start' | 'pause' | 'resume' | 'skip' | 'reset'

export interface PomodoroSettings {
  enabled: boolean
  focusMin: number
  shortBreakMin: number
  longBreakMin: number
  /** Focus sessions before a long break. */
  cyclesBeforeLong: number
  sound: boolean
}

export interface PomodoroState {
  phase: PomodoroPhase
  status: PomodoroStatus
  /** Set only while running. */
  endsAt: number | null
  /** Set only while paused. */
  pausedRemainingMs: number | null
  /** Focus sessions finished in the current cycle (reset after a long break). */
  completedFocus: number
}

export const DEFAULT_POMODORO: PomodoroSettings = {
  enabled: true,
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  cyclesBeforeLong: 4,
  sound: true
}

export const PHASE_LABEL: Record<PomodoroPhase, string> = { focus: 'Foco', shortBreak: 'Pausa', longBreak: 'Pausa longa' }

const MIN = 60_000

export function initialPomodoro(): PomodoroState {
  return { phase: 'focus', status: 'idle', endsAt: null, pausedRemainingMs: null, completedFocus: 0 }
}

function clampInt(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback
  return Math.min(hi, Math.max(lo, n))
}

/** Fill missing fields with defaults and bound durations (1–180 min) and cycles (1–12). */
export function clampSettings(p: Partial<PomodoroSettings> | undefined): PomodoroSettings {
  const d = DEFAULT_POMODORO
  return {
    enabled: p?.enabled ?? d.enabled,
    sound: p?.sound ?? d.sound,
    focusMin: clampInt(p?.focusMin, 1, 180, d.focusMin),
    shortBreakMin: clampInt(p?.shortBreakMin, 1, 180, d.shortBreakMin),
    longBreakMin: clampInt(p?.longBreakMin, 1, 180, d.longBreakMin),
    cyclesBeforeLong: clampInt(p?.cyclesBeforeLong, 1, 12, d.cyclesBeforeLong)
  }
}

export function phaseMs(phase: PomodoroPhase, s: PomodoroSettings): number {
  return (phase === 'focus' ? s.focusMin : phase === 'shortBreak' ? s.shortBreakMin : s.longBreakMin) * MIN
}

/** The idle state that follows finishing (or skipping) the current phase. */
function advance(st: PomodoroState, s: PomodoroSettings): PomodoroState {
  if (st.phase === 'focus') {
    const done = st.completedFocus + 1
    return { ...initialPomodoro(), phase: done >= s.cyclesBeforeLong ? 'longBreak' : 'shortBreak', completedFocus: done }
  }
  return { ...initialPomodoro(), completedFocus: st.phase === 'longBreak' ? 0 : st.completedFocus }
}

export function applyCommand(st: PomodoroState, cmd: PomodoroCommand, s: PomodoroSettings, now: number): PomodoroState {
  switch (cmd) {
    case 'start':
      return st.status === 'idle' ? { ...st, status: 'running', endsAt: now + phaseMs(st.phase, s), pausedRemainingMs: null } : st
    case 'pause':
      return st.status === 'running' ? { ...st, status: 'paused', endsAt: null, pausedRemainingMs: Math.max(0, st.endsAt! - now) } : st
    case 'resume':
      return st.status === 'paused' ? { ...st, status: 'running', endsAt: now + st.pausedRemainingMs!, pausedRemainingMs: null } : st
    case 'skip':
      return advance(st, s)
    case 'reset':
      return initialPomodoro()
  }
}

/** Advance a running phase whose end has passed; `finished` names the phase that just ended. */
export function elapse(st: PomodoroState, s: PomodoroSettings, now: number): { state: PomodoroState; finished: PomodoroPhase | null } {
  if (st.status !== 'running' || st.endsAt === null || now < st.endsAt) return { state: st, finished: null }
  return { state: advance(st, s), finished: st.phase }
}

export function remainingMs(st: PomodoroState, s: PomodoroSettings, now: number): number {
  if (st.status === 'running') return Math.max(0, st.endsAt! - now)
  if (st.status === 'paused') return st.pausedRemainingMs!
  return phaseMs(st.phase, s)
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** What the sidebar widget shows; null = hidden (Pomodoro turned off). */
export function pomodoroView(
  st: PomodoroState,
  s: PomodoroSettings,
  now: number
): { label: string; clock: string; status: PomodoroStatus; completedFocus: number; cycles: number } | null {
  if (!s.enabled) return null
  return {
    label: PHASE_LABEL[st.phase],
    clock: formatClock(remainingMs(st, s, now)),
    status: st.status,
    completedFocus: st.completedFocus,
    cycles: s.cyclesBeforeLong
  }
}

/** Accept a stored state only if it is internally consistent; otherwise start fresh. */
export function sanitizeState(raw: unknown): PomodoroState {
  const r = raw as Partial<PomodoroState> | null
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  if (!r || typeof r !== 'object' || !(r.phase && r.phase in PHASE_LABEL)) return initialPomodoro()
  const completedFocus = num(r.completedFocus) && r.completedFocus >= 0 ? Math.floor(r.completedFocus) : 0
  if (r.status === 'running' && num(r.endsAt)) return { phase: r.phase, status: 'running', endsAt: r.endsAt, pausedRemainingMs: null, completedFocus }
  if (r.status === 'paused' && num(r.pausedRemainingMs) && r.pausedRemainingMs >= 0) return { phase: r.phase, status: 'paused', endsAt: null, pausedRemainingMs: r.pausedRemainingMs, completedFocus }
  if (r.status === 'idle') return { ...initialPomodoro(), phase: r.phase, completedFocus }
  return initialPomodoro()
}
