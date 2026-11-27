import { describe, expect, it } from 'vitest'
import { type ScheduledTask, type TaskSchedule, dueAt, nextRunAt } from '@shared/tasks'

/** Local wall-clock time, so the tests hold in any timezone. */
const at = (y: number, mo: number, d: number, h = 0, mi = 0): number => new Date(y, mo - 1, d, h, mi).getTime()

function task(schedule: TaskSchedule, armedAt: number, over: Partial<ScheduledTask> = {}): ScheduledTask {
  return {
    id: 't1',
    name: 'Relatório',
    cwd: '/tmp',
    prompt: 'resuma',
    schedule,
    skipPermissions: false,
    active: true,
    createdAt: armedAt,
    armedAt,
    lastError: null,
    ...over
  }
}

describe('next run', () => {
  const daily: TaskSchedule = { kind: 'daily', time: '18:00' }

  it('daily before the time runs today', () => {
    expect(nextRunAt(daily, at(2026, 11, 27, 9, 0))).toBe(at(2026, 11, 27, 18, 0))
  })

  it('daily created at 19:00 for 18:00 runs only tomorrow 18:00', () => {
    expect(nextRunAt(daily, at(2026, 11, 27, 19, 0))).toBe(at(2026, 11, 28, 18, 0))
  })

  it('daily exactly at the time runs the next day (strictly after)', () => {
    expect(nextRunAt(daily, at(2026, 11, 27, 18, 0))).toBe(at(2026, 11, 28, 18, 0))
  })

  it('weekly picks the next marked day only', () => {
    // 2026-11-30 is a Monday; days 1 = Seg, 3 = Qua
    const weekly: TaskSchedule = { kind: 'weekly', days: [1, 3], time: '09:00' }
    expect(nextRunAt(weekly, at(2026, 11, 30, 10, 0))).toBe(at(2026, 12, 2, 9, 0))
    expect(nextRunAt(weekly, at(2026, 11, 30, 8, 0))).toBe(at(2026, 11, 30, 9, 0))
    expect(nextRunAt(weekly, at(2026, 12, 2, 9, 0))).toBe(at(2026, 12, 7, 9, 0))
  })

  it('once is its instant while ahead, none after', () => {
    const once: TaskSchedule = { kind: 'once', at: at(2026, 11, 30, 14, 0) }
    expect(nextRunAt(once, at(2026, 11, 29))).toBe(at(2026, 11, 30, 14, 0))
    expect(nextRunAt(once, at(2026, 11, 30, 14, 0))).toBeNull()
  })

  it('manual never has a next run', () => {
    expect(nextRunAt({ kind: 'manual' }, at(2026, 11, 27))).toBeNull()
  })
})

describe('due', () => {
  it('a daily task is due once its time after armedAt has come', () => {
    const t = task({ kind: 'daily', time: '18:00' }, at(2026, 11, 27, 9, 0))
    expect(dueAt(t, at(2026, 11, 27, 17, 59))).toBeNull()
    expect(dueAt(t, at(2026, 11, 27, 18, 0))).toBe(at(2026, 11, 27, 18, 0))
  })

  it('missed runs give one due time, the first after armedAt', () => {
    const t = task({ kind: 'daily', time: '18:00' }, at(2026, 11, 24, 19, 0))
    expect(dueAt(t, at(2026, 11, 27, 20, 0))).toBe(at(2026, 11, 25, 18, 0))
  })

  it('a paused task is never due', () => {
    const t = task({ kind: 'daily', time: '18:00' }, at(2026, 11, 27, 9, 0), { active: false })
    expect(dueAt(t, at(2026, 11, 28, 20, 0))).toBeNull()
  })

  it('a manual task is never due, even days later', () => {
    const t = task({ kind: 'manual' }, at(2026, 11, 1))
    expect(dueAt(t, at(2026, 12, 31))).toBeNull()
  })
})
