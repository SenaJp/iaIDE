import { describe, expect, it } from 'vitest'
import {
  type ScheduledTask,
  type TaskDraft,
  type TaskRun,
  type TaskSchedule,
  chatDestination,
  chatOpening,
  deleteConfirmMessage,
  dueAt,
  fromLocalInput,
  isBusyState,
  nextRunAt,
  runTitle,
  scheduleLabel,
  sidebarRuns,
  toLocalInput,
  validateTask
} from '@shared/tasks'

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

describe('validate', () => {
  const now = at(2026, 11, 27, 12, 0)
  const ok: TaskDraft = { name: 'Relatório', cwd: '/pasta', prompt: 'resuma', schedule: { kind: 'daily', time: '18:00' }, skipPermissions: false, active: true }
  const exists = (p: string): boolean => p === '/pasta'
  const check = (over: Partial<TaskDraft>): string | null => validateTask({ ...ok, ...over }, now, exists)

  it('accepts a valid task', () => {
    expect(check({})).toBeNull()
  })

  it('validate name: 1 to 60 characters after trimming', () => {
    const msg = 'Nome deve ter de 1 a 60 caracteres'
    expect(check({ name: '' })).toBe(msg)
    expect(check({ name: '   ' })).toBe(msg)
    expect(check({ name: 'a'.repeat(61) })).toBe(msg)
    expect(check({ name: 'a'.repeat(60) })).toBeNull()
    expect(check({ name: `  ${'a'.repeat(60)}  ` })).toBeNull()
    // An emoji counts as one character.
    expect(check({ name: '📊'.repeat(60) })).toBeNull()
    expect(check({ name: `${'a'.repeat(59)}📊` })).toBeNull()
    expect(check({ name: '📊'.repeat(61) })).toBe(msg)
  })

  it('validate prompt: 1 to 20000 characters', () => {
    const msg = 'Prompt deve ter de 1 a 20000 caracteres'
    expect(check({ prompt: '' })).toBe(msg)
    expect(check({ prompt: '  \n ' })).toBe(msg)
    expect(check({ prompt: 'a'.repeat(20001) })).toBe(msg)
    expect(check({ prompt: 'a'.repeat(20000) })).toBeNull()
    expect(check({ prompt: '📊'.repeat(20000) })).toBeNull()
    expect(check({ prompt: '📊'.repeat(20001) })).toBe(msg)
  })

  it('validate folder: must exist', () => {
    expect(check({ cwd: '/sumiu' })).toBe('Pasta não encontrada')
  })

  it('validate schedule: weekly without days, bad time or past once are rejected', () => {
    const msg = 'Agenda inválida'
    expect(check({ schedule: { kind: 'weekly', days: [], time: '09:00' } })).toBe(msg)
    expect(check({ schedule: { kind: 'weekly', days: [7], time: '09:00' } })).toBe(msg)
    expect(check({ schedule: { kind: 'daily', time: '24:00' } })).toBe(msg)
    expect(check({ schedule: { kind: 'daily', time: '9:00' } })).toBe(msg)
    expect(check({ schedule: { kind: 'once', at: now - 60_000 } })).toBe(msg)
    expect(check({ schedule: { kind: 'once', at: now } })).toBe(msg)
    expect(check({ schedule: { kind: 'daily', time: '23:59' } })).toBeNull()
    expect(check({ schedule: { kind: 'daily', time: '00:00' } })).toBeNull()
    expect(check({ schedule: { kind: 'weekly', days: [0, 6], time: '09:00' } })).toBeNull()
    expect(check({ schedule: { kind: 'once', at: now + 60_000 } })).toBeNull()
    expect(check({ schedule: { kind: 'manual' } })).toBeNull()
  })
})

describe('labels', () => {
  it('run title: name, dash, local dd/mm HH:MM with zero padding', () => {
    expect(runTitle('Relatório', at(2026, 3, 5, 9, 7))).toBe('Relatório — 05/03 09:07')
    expect(runTitle('Relatório', at(2026, 11, 30, 18, 0))).toBe('Relatório — 30/11 18:00')
  })

  it('schedule label per kind, Pausada when paused', () => {
    const t = (schedule: TaskSchedule, active = true): ScheduledTask => task(schedule, 0, { active })
    expect(scheduleLabel(t({ kind: 'daily', time: '18:00' }))).toBe('Todo dia 18:00')
    expect(scheduleLabel(t({ kind: 'weekly', days: [3, 1], time: '09:00' }))).toBe('Seg, Qua 09:00')
    expect(scheduleLabel(t({ kind: 'once', at: at(2026, 11, 30, 14, 0) }))).toBe('30/11 14:00')
    expect(scheduleLabel(t({ kind: 'manual' }))).toBe('Manual')
    expect(scheduleLabel(t({ kind: 'daily', time: '18:00' }, false))).toBe('Pausada')
    expect(scheduleLabel(t({ kind: 'manual' }, false))).toBe('Pausada')
  })

  it('sidebar runs: the 3 newest first, more only above 3', () => {
    const run = (n: number): TaskRun => ({ taskId: 't1', sessionId: `s${n}`, title: `r${n}`, startedAt: n * 1000 })
    const five = [run(2), run(5), run(1), run(4), run(3)]
    expect(sidebarRuns(five)).toEqual({ shown: [run(5), run(4), run(3)], more: true })
    expect(sidebarRuns([run(1), run(3), run(2)])).toEqual({ shown: [run(3), run(2), run(1)], more: false })
    expect(sidebarRuns([])).toEqual({ shown: [], more: false })
  })

  it('datetime-local input round trip in local time', () => {
    expect(toLocalInput(at(2026, 3, 5, 9, 7))).toBe('2026-03-05T09:07')
    expect(fromLocalInput('2026-03-05T09:07')).toBe(at(2026, 3, 5, 9, 7))
    expect(fromLocalInput('')).toBeNull()
    expect(fromLocalInput('amanhã')).toBeNull()
  })
})

describe('delete confirm', () => {
  it('delete confirm names the task and says its chats stay with Claude', () => {
    expect(deleteConfirmMessage('Relatório')).toBe('Excluir a tarefa Relatório? As conversas já criadas continuam no Claude.')
  })
})

describe('busy state', () => {
  it('busy state: running and waiting skip the next time; idle, exited and unknown do not', () => {
    expect(isBusyState('running')).toBe(true)
    expect(isBusyState('waiting')).toBe(true)
    expect(isBusyState('idle')).toBe(false)
    expect(isBusyState('exited')).toBe(false)
    expect(isBusyState(undefined)).toBe(false)
  })
})

describe('chat destination', () => {
  const worktreeOf = (cwd: string): string => (cwd.startsWith('/repo/') ? '/repo' : cwd)
  const taskSessions = { 'run-1': 'task-a' }

  it('a task run opens its task screen, also when its folder is inside a worktree', () => {
    expect(chatDestination('run-1', '/Users/me/Sites', taskSessions, worktreeOf)).toEqual({ kind: 'task', id: 'task-a' })
    expect(chatDestination('run-1', '/repo/src', taskSessions, worktreeOf)).toEqual({ kind: 'task', id: 'task-a' })
  })

  it('chat destination: an ended task run is resumed in the task folder on the task screen; a live one shows its tab', () => {
    const view = { kind: 'task', id: 'task-a' }
    expect(chatOpening({ sessionId: 'run-1', cwd: '/Users/me/Sites', ptyId: null }, taskSessions, worktreeOf)).toEqual({
      kind: 'resume',
      view,
      cwd: '/Users/me/Sites',
      sessionId: 'run-1'
    })
    expect(chatOpening({ sessionId: 'run-1', cwd: '/repo/src', ptyId: 'p1' }, taskSessions, worktreeOf)).toEqual({ kind: 'tab', view, key: '/repo/src', ptyId: 'p1' })
  })

  it('chat destination: any other chat shows its tab or resumes in its worktree', () => {
    const view = { kind: 'worktree', path: '/repo' }
    expect(chatOpening({ sessionId: 'other', cwd: '/repo/src', ptyId: null }, taskSessions, worktreeOf)).toEqual({ kind: 'resume', view, cwd: '/repo', sessionId: 'other' })
    expect(chatOpening({ sessionId: 'other', cwd: '/repo/src', ptyId: 'p2' }, taskSessions, worktreeOf)).toEqual({ kind: 'tab', view, key: '/repo', ptyId: 'p2' })
  })

  it('any other chat opens the worktree of its folder', () => {
    expect(chatDestination('other', '/repo/src', taskSessions, worktreeOf)).toEqual({ kind: 'worktree', path: '/repo' })
    expect(chatDestination('other', '/Users/me/Sites', {}, worktreeOf)).toEqual({ kind: 'worktree', path: '/Users/me/Sites' })
  })
})
