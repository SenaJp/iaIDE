import { describe, expect, it } from 'vitest'
import {
  DEFAULT_POMODORO,
  applyCommand,
  clampSettings,
  elapse,
  initialPomodoro,
  pomodoroView,
  remainingMs,
  sanitizeState,
  type PomodoroSettings,
  type PomodoroState
} from '../src/shared/pomodoro'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import type { Preferences } from '../src/shared/types'

const MIN = 60_000
const s: PomodoroSettings = { enabled: true, focusMin: 25, shortBreakMin: 5, longBreakMin: 15, cyclesBeforeLong: 4, sound: true }
const T0 = 1_700_000_000_000

/** Run the current (idle) phase to its end through the clock. */
function finish(state: PomodoroState, settings = s, at = T0): PomodoroState {
  const running = applyCommand(state, 'start', settings, at)
  return elapse(running, settings, running.endsAt!).state
}

describe('pomodoro state machine', () => {
  it('start runs the idle phase until now + its duration', () => {
    const st = applyCommand(initialPomodoro(), 'start', s, T0)
    expect(st).toMatchObject({ phase: 'focus', status: 'running', endsAt: T0 + 25 * MIN })
    const brk = applyCommand({ ...initialPomodoro(), phase: 'shortBreak' }, 'start', s, T0)
    expect(brk).toMatchObject({ phase: 'shortBreak', status: 'running', endsAt: T0 + 5 * MIN })
  })

  it('view shows label and clock while running', () => {
    const st = applyCommand(initialPomodoro(), 'start', s, T0)
    expect(pomodoroView(st, s, T0 + 90_500)).toMatchObject({ label: 'Foco', clock: '23:30', status: 'running' })
    const long = applyCommand({ ...initialPomodoro(), phase: 'longBreak' }, 'start', s, T0)
    expect(pomodoroView(long, s, T0)).toMatchObject({ label: 'Pausa longa', clock: '15:00' })
    const short = applyCommand({ ...initialPomodoro(), phase: 'shortBreak' }, 'start', s, T0)
    expect(pomodoroView(short, s, T0 + 4 * MIN + 59_001)).toMatchObject({ label: 'Pausa', clock: '00:01' })
  })

  it('focus end picks short or long break', () => {
    const first = finish(initialPomodoro())
    expect(first).toMatchObject({ phase: 'shortBreak', completedFocus: 1 })
    const third = finish({ ...initialPomodoro(), completedFocus: 2 })
    expect(third).toMatchObject({ phase: 'shortBreak', completedFocus: 3 })
    const fourth = finish({ ...initialPomodoro(), completedFocus: 3 })
    expect(fourth).toMatchObject({ phase: 'longBreak', completedFocus: 4 })
    const two = { ...s, cyclesBeforeLong: 2 }
    expect(finish({ ...initialPomodoro(), completedFocus: 1 }, two)).toMatchObject({ phase: 'longBreak' })
    // Cycles lowered below a counter already past it still lead to a long break.
    expect(finish({ ...initialPomodoro(), completedFocus: 3 }, two)).toMatchObject({ phase: 'longBreak', completedFocus: 4 })
  })

  it('break end returns to focus', () => {
    const afterShort = finish({ ...initialPomodoro(), phase: 'shortBreak', completedFocus: 1 })
    expect(afterShort).toMatchObject({ phase: 'focus', completedFocus: 1 })
    const afterLong = finish({ ...initialPomodoro(), phase: 'longBreak', completedFocus: 4 })
    expect(afterLong.phase).toBe('focus')
  })

  it('long break resets the cycle', () => {
    expect(finish({ ...initialPomodoro(), phase: 'longBreak', completedFocus: 4 }).completedFocus).toBe(0)
  })

  it('clock end leaves next phase idle with its full duration', () => {
    const running = applyCommand(initialPomodoro(), 'start', s, T0)
    const before = elapse(running, s, T0 + 25 * MIN - 1)
    expect(before.finished).toBeNull()
    expect(before.state).toEqual(running)
    const { state, finished } = elapse(running, s, T0 + 25 * MIN)
    expect(finished).toBe('focus')
    expect(state).toMatchObject({ phase: 'shortBreak', status: 'idle', endsAt: null })
    expect(remainingMs(state, s, T0 + 99 * MIN)).toBe(5 * MIN)
  })

  it('pause and resume keep remaining time', () => {
    const running = applyCommand(initialPomodoro(), 'start', s, T0)
    const paused = applyCommand(running, 'pause', s, T0 + 10 * MIN)
    expect(paused.status).toBe('paused')
    expect(remainingMs(paused, s, T0 + 60 * MIN)).toBe(15 * MIN)
    const resumed = applyCommand(paused, 'resume', s, T0 + 60 * MIN)
    expect(resumed).toMatchObject({ status: 'running', endsAt: T0 + 75 * MIN })
  })

  it('skip advances like completion and leaves the next phase idle', () => {
    const running = applyCommand({ ...initialPomodoro(), completedFocus: 3 }, 'start', s, T0)
    const skipped = applyCommand(running, 'skip', s, T0 + MIN)
    expect(skipped).toMatchObject({ phase: 'longBreak', status: 'idle', completedFocus: 4, endsAt: null })
    const fromIdle = applyCommand(initialPomodoro(), 'skip', s, T0)
    expect(fromIdle).toMatchObject({ phase: 'shortBreak', status: 'idle', completedFocus: 1 })
  })

  it('reset returns to idle focus with 0 completed', () => {
    const running = applyCommand({ ...initialPomodoro(), phase: 'shortBreak', completedFocus: 2 }, 'start', s, T0)
    expect(applyCommand(running, 'reset', s, T0)).toEqual({ phase: 'focus', status: 'idle', endsAt: null, pausedRemainingMs: null, completedFocus: 0 })
  })

  it('invalid commands are no-ops', () => {
    const idle = initialPomodoro()
    expect(applyCommand(idle, 'pause', s, T0)).toEqual(idle)
    expect(applyCommand(idle, 'resume', s, T0)).toEqual(idle)
    const running = applyCommand(idle, 'start', s, T0)
    expect(applyCommand(running, 'resume', s, T0 + MIN)).toEqual(running)
    expect(applyCommand(running, 'start', s, T0 + MIN)).toEqual(running)
  })

  it('disabling resets and hides the widget view', () => {
    expect(pomodoroView(initialPomodoro(), { ...s, enabled: false }, T0)).toBeNull()
    expect(pomodoroView(initialPomodoro(), s, T0)).not.toBeNull()
  })

  it('idle view follows settings', () => {
    expect(pomodoroView(initialPomodoro(), { ...s, focusMin: 10 }, T0)).toMatchObject({ label: 'Foco', clock: '10:00', status: 'idle' })
  })

  it('clamps settings to 1–180 minutes and 1–12 cycles, rounded', () => {
    expect(clampSettings({ focusMin: 0, shortBreakMin: 999, longBreakMin: 14.6, cyclesBeforeLong: 40 })).toMatchObject({
      focusMin: 1,
      shortBreakMin: 180,
      longBreakMin: 15,
      cyclesBeforeLong: 12
    })
    expect(clampSettings({ cyclesBeforeLong: -3, focusMin: Number.NaN })).toMatchObject({ cyclesBeforeLong: 1, focusMin: 25 })
  })

  it('sanitizes stored state', () => {
    expect(sanitizeState(null)).toEqual(initialPomodoro())
    expect(sanitizeState({ phase: 'nap', status: 'running' })).toEqual(initialPomodoro())
    expect(sanitizeState({ phase: 'focus', status: 'running', endsAt: null, completedFocus: 1 })).toEqual(initialPomodoro())
    expect(sanitizeState({ phase: 'shortBreak', status: 'paused', endsAt: null, pausedRemainingMs: -60_000, completedFocus: 2 })).toEqual(initialPomodoro())
    const ok: PomodoroState = { phase: 'shortBreak', status: 'paused', endsAt: null, pausedRemainingMs: 120_000, completedFocus: 2 }
    expect(sanitizeState(ok)).toEqual(ok)
  })

  it('defaults are 25/5/15 with 4 cycles, sound and enabled on', () => {
    expect(DEFAULT_POMODORO).toEqual({ enabled: true, focusMin: 25, shortBreakMin: 5, longBreakMin: 15, cyclesBeforeLong: 4, sound: true })
  })
})

describe('pomodoro preferences', () => {
  it('defaults fill older stored preferences without pomodoro', () => {
    expect(withDefaults({ theme: 'x' } as Partial<Preferences>).pomodoro).toEqual(DEFAULT_POMODORO)
    expect(DEFAULT_PREFERENCES.pomodoro).toEqual(DEFAULT_POMODORO)
  })

  it('clamps settings stored out of range and keeps valid ones', () => {
    const p = withDefaults({ pomodoro: { focusMin: 500, cyclesBeforeLong: 0, sound: false } } as unknown as Partial<Preferences>).pomodoro
    expect(p).toEqual({ enabled: true, focusMin: 180, shortBreakMin: 5, longBreakMin: 15, cyclesBeforeLong: 1, sound: false })
  })
})
