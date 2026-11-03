import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PomodoroService } from '../src/main/services/pomodoro'
import { DEFAULT_POMODORO, type PomodoroSettings, type PomodoroState } from '../src/shared/pomodoro'

const MIN = 60_000
const T0 = 1_700_000_000_000

function setup(opts: { settings?: Partial<PomodoroSettings>; stored?: unknown } = {}) {
  let settings: PomodoroSettings = { ...DEFAULT_POMODORO, ...opts.settings }
  let saved: unknown = opts.stored ?? null
  const notes: { title: string; body: string; silent: boolean }[] = []
  const broadcasts: PomodoroState[] = []
  const svc = new PomodoroService({
    now: () => Date.now(),
    settings: () => settings,
    load: () => saved,
    save: (s) => (saved = s),
    notify: (title, body, silent) => notes.push({ title, body, silent }),
    broadcast: (s) => broadcasts.push(s)
  })
  return {
    svc,
    notes,
    broadcasts,
    saved: () => saved as PomodoroState,
    setSettings: (p: Partial<PomodoroSettings>) => (settings = { ...settings, ...p })
  }
}

describe('PomodoroService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
  })
  afterEach(() => vi.useRealTimers())

  it('focus end notifies with the next short or long break and its minutes', () => {
    const t = setup()
    t.svc.command('start')
    vi.advanceTimersByTime(25 * MIN)
    expect(t.notes).toEqual([{ title: 'Foco concluído 🍅', body: 'Hora da pausa: 5 min', silent: false }])
    expect(t.svc.state).toMatchObject({ phase: 'shortBreak', status: 'idle' })
    expect(t.saved()).toEqual(t.svc.state)
    expect(t.broadcasts.at(-1)).toEqual(t.svc.state)

    const long = setup({ stored: { phase: 'focus', status: 'idle', endsAt: null, pausedRemainingMs: null, completedFocus: 3 } })
    long.svc.command('start')
    vi.advanceTimersByTime(25 * MIN)
    expect(long.notes).toEqual([{ title: 'Foco concluído 🍅', body: 'Hora da pausa longa: 15 min', silent: false }])
  })

  it('break end notifies the next focus and its minutes', () => {
    const t = setup({ settings: { focusMin: 50 }, stored: { phase: 'shortBreak', status: 'idle', endsAt: null, pausedRemainingMs: null, completedFocus: 1 } })
    t.svc.command('start')
    vi.advanceTimersByTime(5 * MIN - 1)
    expect(t.notes).toEqual([])
    vi.advanceTimersByTime(1)
    expect(t.notes).toEqual([{ title: 'Pausa encerrada', body: 'Hora de focar: 50 min', silent: false }])
    expect(t.svc.state).toMatchObject({ phase: 'focus', status: 'idle' })
  })

  it('sound setting off makes the notification silent', () => {
    const t = setup({ settings: { sound: false, focusMin: 1 } })
    t.svc.command('start')
    vi.advanceTimersByTime(MIN)
    expect(t.notes).toHaveLength(1)
    expect(t.notes[0].silent).toBe(true)
  })

  it('skip advances without notification', () => {
    const t = setup()
    t.svc.command('start')
    t.svc.command('skip')
    vi.advanceTimersByTime(60 * MIN)
    expect(t.notes).toEqual([])
    expect(t.svc.state).toMatchObject({ phase: 'shortBreak', status: 'idle', completedFocus: 1 })
  })

  it('paused timer does not fire', () => {
    const t = setup()
    t.svc.command('start')
    vi.advanceTimersByTime(10 * MIN)
    t.svc.command('pause')
    vi.advanceTimersByTime(60 * MIN)
    expect(t.notes).toEqual([])
    t.svc.command('resume')
    vi.advanceTimersByTime(15 * MIN)
    expect(t.notes).toHaveLength(1)
  })

  it('restores saved state and keeps the original end', () => {
    const stored: PomodoroState = { phase: 'focus', status: 'running', endsAt: T0 + 10 * MIN, pausedRemainingMs: null, completedFocus: 2 }
    const t = setup({ stored })
    expect(t.svc.state).toEqual(stored)
    vi.advanceTimersByTime(10 * MIN)
    expect(t.notes).toHaveLength(1)
    expect(t.svc.state).toMatchObject({ phase: 'shortBreak', completedFocus: 3 })
  })

  it('overdue phase completes silently on restore', () => {
    const t = setup({ stored: { phase: 'focus', status: 'running', endsAt: T0 - MIN, pausedRemainingMs: null, completedFocus: 0 } })
    expect(t.svc.state).toMatchObject({ phase: 'shortBreak', status: 'idle', completedFocus: 1 })
    expect(t.saved()).toEqual(t.svc.state)
    vi.advanceTimersByTime(60 * MIN)
    expect(t.notes).toEqual([])
  })

  it('disabling resets the timer', () => {
    const t = setup()
    t.svc.command('start')
    t.setSettings({ enabled: false })
    t.svc.settingsChanged()
    expect(t.svc.state).toEqual({ phase: 'focus', status: 'idle', endsAt: null, pausedRemainingMs: null, completedFocus: 0 })
    vi.advanceTimersByTime(60 * MIN)
    expect(t.notes).toEqual([])
  })
  it('disabling resets a saved running timer at boot', () => {
    const t = setup({ settings: { enabled: false }, stored: { phase: 'focus', status: 'running', endsAt: T0 + MIN, pausedRemainingMs: null, completedFocus: 2 } })
    expect(t.svc.state).toEqual({ phase: 'focus', status: 'idle', endsAt: null, pausedRemainingMs: null, completedFocus: 0 })
    expect(t.saved()).toEqual(t.svc.state)
    vi.advanceTimersByTime(60 * MIN)
    expect(t.notes).toEqual([])
  })
})
