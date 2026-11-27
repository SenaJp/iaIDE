import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScheduledTask, TaskDraft } from '@shared/tasks'
import type { PtyInfo } from '@shared/types'
import { openDb, type Db } from '../src/main/db'
import { type RunTarget, SchedulerService } from '../src/main/services/scheduler'
import { TaskStore } from '../src/main/services/taskStore'

const at = (y: number, mo: number, d: number, h = 0, mi = 0): number => new Date(y, mo - 1, d, h, mi).getTime()
const HOUR = 3_600_000
const DAY = 24 * HOUR

let tmp: string
let folder: string
let db: Db
let store: TaskStore

interface Launch {
  at: number
  task: ScheduledTask
  sessionId: string
}

function harness(): {
  svc: SchedulerService
  launches: Launch[]
  notes: { title: string; target: RunTarget | null }[]
  emits: { taskId: string; ptyId: string; focus: boolean }[]
  titles: Record<string, string>
  busy: Set<string>
  prefs: { notifications: boolean }
} {
  const launches: Launch[] = []
  const notes: { title: string; target: RunTarget | null }[] = []
  const emits: { taskId: string; ptyId: string; focus: boolean }[] = []
  const titles: Record<string, string> = {}
  const busy = new Set<string>()
  const prefs = { notifications: true }
  const svc = new SchedulerService({
    notificationsOn: () => prefs.notifications,
    now: () => Date.now(),
    store,
    dirExists: (p) => fs.existsSync(p),
    isBusy: (id) => busy.has(id),
    launch: (task) => {
      const sessionId = `s${launches.length + 1}`
      launches.push({ at: Date.now(), task, sessionId })
      const pty: PtyInfo = { ptyId: `p-${sessionId}`, cwd: task.cwd, mode: 'new', sessionId, title: 'claude' }
      return pty
    },
    rename: (id, title) => (titles[id] = title),
    notify: (title, target) => notes.push({ title, target }),
    emit: (taskId, pty, focus) => emits.push({ taskId, ptyId: pty.ptyId, focus }),
    changed: () => undefined
  })
  return { svc, launches, notes, emits, titles, busy, prefs }
}

const draft = (over: Partial<TaskDraft> = {}): TaskDraft => ({
  name: 'Relatório',
  cwd: folder,
  prompt: 'resuma o que subiu no ClickUp',
  schedule: { kind: 'daily', time: '18:00' },
  skipPermissions: false,
  active: true,
  ...over
})

let services: SchedulerService[] = []
function started(): ReturnType<typeof harness> {
  const h = harness()
  services.push(h.svc)
  h.svc.start()
  return h
}

beforeEach(() => {
  vi.useFakeTimers()
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-scheduler-')))
  folder = path.join(tmp, 'Sites')
  fs.mkdirSync(folder)
  db = openDb(path.join(tmp, 'index.db'))
  store = new TaskStore(db)
})

afterEach(() => {
  for (const s of services) s.dispose()
  services = []
  vi.useRealTimers()
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('scheduler', () => {
  it('daily: fires at 18:00 on consecutive days and not before, in the task folder with its prompt', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    store.save(draft(), Date.now())
    const h = started()
    vi.advanceTimersByTime(at(2026, 11, 27, 17, 59) - Date.now())
    expect(h.launches).toEqual([])
    vi.advanceTimersByTime(at(2026, 11, 28, 18, 30) - Date.now())
    expect(h.launches.map((l) => l.at)).toEqual([at(2026, 11, 27, 18, 0), at(2026, 11, 28, 18, 0)])
    expect(h.launches[0].task).toMatchObject({ cwd: folder, prompt: 'resuma o que subiu no ClickUp' })
  })

  it('weekly: fires on the marked days only', () => {
    // 2026-11-30 is a Monday; Seg (1) and Qua (3) at 09:00.
    vi.setSystemTime(at(2026, 11, 30, 8, 0))
    store.save(draft({ schedule: { kind: 'weekly', days: [1, 3], time: '09:00' } }), Date.now())
    const h = started()
    vi.advanceTimersByTime(at(2026, 12, 3, 12, 0) - Date.now())
    expect(h.launches.map((l) => l.at)).toEqual([at(2026, 11, 30, 9, 0), at(2026, 12, 2, 9, 0)])
  })

  it('once fires at its instant and never again', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    store.save(draft({ schedule: { kind: 'once', at: at(2026, 11, 27, 14, 0) } }), Date.now())
    const h = started()
    vi.advanceTimersByTime(2 * DAY)
    expect(h.launches.map((l) => l.at)).toEqual([at(2026, 11, 27, 14, 0)])
  })

  it('once pauses the task after it fires', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft({ schedule: { kind: 'once', at: at(2026, 11, 27, 14, 0) } }), Date.now())
    started()
    expect(store.get(t.id)!.active).toBe(true)
    vi.advanceTimersByTime(6 * HOUR)
    expect(store.get(t.id)!.active).toBe(false)
  })

  it('catch-up: three missed times fire exactly once when the app starts', () => {
    vi.setSystemTime(at(2026, 11, 24, 19, 0))
    store.save(draft(), Date.now())
    // App closed until the 27th at 20:00: the 25th, 26th and 27th at 18:00 went by.
    vi.setSystemTime(at(2026, 11, 27, 20, 0))
    const h = started()
    expect(h.launches.map((l) => l.at)).toEqual([at(2026, 11, 27, 20, 0)])
    vi.advanceTimersByTime(at(2026, 11, 28, 17, 0) - Date.now())
    expect(h.launches).toHaveLength(1)
  })

  it('busy: a previous run still running or waiting skips the time and notifies; an idle one does not', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft(), Date.now())
    const h = started()
    vi.advanceTimersByTime(at(2026, 11, 27, 18, 0) - Date.now())
    expect(h.launches).toHaveLength(1)
    h.busy.add(h.launches[0].sessionId)
    h.notes.length = 0
    vi.advanceTimersByTime(DAY)
    expect(h.launches).toHaveLength(1)
    expect(h.notes).toEqual([{ title: 'Relatório ainda em execução — horário pulado', target: null }])
    expect(store.runs(t.id)).toHaveLength(1)
    // Idle again: the next day opens a new chat.
    h.busy.clear()
    vi.advanceTimersByTime(DAY)
    expect(h.launches.map((l) => l.at)).toEqual([at(2026, 11, 27, 18, 0), at(2026, 11, 29, 18, 0)])
  })

  it('paused: a paused task does not fire at its time', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    store.save(draft({ active: false }), Date.now())
    const h = started()
    vi.advanceTimersByTime(3 * DAY)
    expect(h.launches).toEqual([])
  })

  it('start notification: a scheduled run notifies "Tarefa iniciada" with its chat; run now does not', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft(), Date.now())
    const h = started()
    h.svc.runNow(t.id)
    expect(h.notes).toEqual([])
    vi.advanceTimersByTime(at(2026, 11, 27, 18, 0) - Date.now())
    expect(h.notes).toEqual([{ title: 'Tarefa iniciada: Relatório', target: { sessionId: 's2', cwd: folder, taskId: t.id } }])
    expect(h.emits).toEqual([
      { taskId: t.id, ptyId: 'p-s1', focus: true },
      { taskId: t.id, ptyId: 'p-s2', focus: false }
    ])
  })

  it('notifications off: start, skip and missing folder notify nothing, the runs and the error still happen', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft(), Date.now())
    const h = harness()
    services.push(h.svc)
    h.prefs.notifications = false
    h.svc.start()
    vi.advanceTimersByTime(at(2026, 11, 27, 18, 0) - Date.now())
    h.busy.add(h.launches[0].sessionId)
    vi.advanceTimersByTime(DAY)
    h.busy.clear()
    fs.rmSync(folder, { recursive: true })
    vi.advanceTimersByTime(DAY)
    expect(h.launches).toHaveLength(1)
    expect(store.get(t.id)!.lastError).toBe('Relatório: pasta não encontrada')
    expect(h.notes).toEqual([])
  })

  it('a run titles its chat "<nome> — dd/mm HH:MM" and records it', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft(), Date.now())
    const h = started()
    vi.advanceTimersByTime(at(2026, 11, 27, 18, 0) - Date.now())
    expect(h.titles).toEqual({ s1: 'Relatório — 27/11 18:00' })
    expect(store.runs(t.id)).toEqual([{ taskId: t.id, sessionId: 's1', title: 'Relatório — 27/11 18:00', startedAt: at(2026, 11, 27, 18, 0) }])
  })

  it('missing folder: no chat, a notification and the error on the task', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft(), Date.now())
    const h = started()
    fs.rmSync(folder, { recursive: true })
    vi.advanceTimersByTime(at(2026, 11, 27, 18, 0) - Date.now())
    expect(h.launches).toEqual([])
    expect(h.notes).toEqual([{ title: 'Relatório: pasta não encontrada', target: null }])
    expect(store.get(t.id)!.lastError).toBe('Relatório: pasta não encontrada')
    // Rearmed: the missed time does not fire again on every tick.
    vi.advanceTimersByTime(HOUR)
    expect(h.notes).toHaveLength(1)
  })

  it('run now opens a chat for a paused task and a manual one, focused, without touching the schedule', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const paused = store.save(draft({ active: false }), Date.now())
    const manual = store.save(draft({ name: 'Manual', schedule: { kind: 'manual' } }), Date.now())
    const h = started()
    h.svc.runNow(paused.id)
    h.svc.runNow(manual.id)
    expect(h.launches.map((l) => l.task.id)).toEqual([paused.id, manual.id])
    expect(h.emits.map((e) => e.focus)).toEqual([true, true])
    expect(store.get(paused.id)).toMatchObject({ active: false, armedAt: at(2026, 11, 27, 9, 0) })
    expect(store.runs(manual.id)[0].title).toBe('Manual — 27/11 09:00')
  })

  it('run now on a missing folder throws the message and records it', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft({ schedule: { kind: 'manual' } }), Date.now())
    const h = started()
    fs.rmSync(folder, { recursive: true })
    expect(() => h.svc.runNow(t.id)).toThrow('Relatório: pasta não encontrada')
    expect(store.get(t.id)!.lastError).toBe('Relatório: pasta não encontrada')
  })

  it('a manual task never fires by itself', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    store.save(draft({ schedule: { kind: 'manual' } }), Date.now())
    const h = started()
    vi.advanceTimersByTime(3 * DAY)
    expect(h.launches).toEqual([])
  })

  it('a removed task no longer fires', () => {
    vi.setSystemTime(at(2026, 11, 27, 9, 0))
    const t = store.save(draft(), Date.now())
    const h = started()
    store.remove(t.id)
    h.svc.changed()
    vi.advanceTimersByTime(2 * DAY)
    expect(h.launches).toEqual([])
  })
})
