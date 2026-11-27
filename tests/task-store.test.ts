import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dueAt, type TaskDraft } from '@shared/tasks'
import { openDb, type Db } from '../src/main/db'
import { TaskStore } from '../src/main/services/taskStore'

let tmp: string
let dbFile: string
let db: Db
let folder: string

const at = (y: number, mo: number, d: number, h = 0, mi = 0): number => new Date(y, mo - 1, d, h, mi).getTime()
const NOW = at(2026, 11, 27, 12, 0)

const draft = (over: Partial<TaskDraft> = {}): TaskDraft => ({
  name: 'Relatório',
  cwd: folder,
  prompt: 'resuma o que subiu no ClickUp',
  schedule: { kind: 'daily', time: '18:00' },
  skipPermissions: true,
  active: true,
  ...over
})

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-tasks-')))
  folder = path.join(tmp, 'Sites')
  fs.mkdirSync(folder)
  dbFile = path.join(tmp, 'index.db')
  db = openDb(dbFile)
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('task store', () => {
  it('persists every field across a reopen of the database', () => {
    const saved = new TaskStore(db).save(draft({ name: '  Relatório  ' }), NOW)
    db.close()
    db = openDb(dbFile)
    const list = new TaskStore(db).list()
    expect(list).toEqual([
      {
        id: saved.id,
        name: 'Relatório',
        cwd: folder,
        prompt: 'resuma o que subiu no ClickUp',
        schedule: { kind: 'daily', time: '18:00' },
        skipPermissions: true,
        active: true,
        createdAt: NOW,
        armedAt: NOW,
        lastError: null
      }
    ])
  })

  it('saving a task in a plain folder does no git init', () => {
    new TaskStore(db).save(draft(), NOW)
    expect(fs.existsSync(path.join(folder, '.git'))).toBe(false)
  })

  it('rejects an invalid draft with the spec message and stores nothing', () => {
    const store = new TaskStore(db)
    expect(() => store.save(draft({ cwd: path.join(tmp, 'sumiu') }), NOW)).toThrow('Pasta não encontrada')
    expect(() => store.save(draft({ name: '' }), NOW)).toThrow('Nome deve ter de 1 a 60 caracteres')
    expect(store.list()).toEqual([])
  })

  it('edit rearms on a schedule change: the old time never fires', () => {
    const store = new TaskStore(db)
    const t = store.save(draft({ schedule: { kind: 'daily', time: '18:00' } }), at(2026, 11, 26, 12, 0))
    // Edited on the 27th at 19:00, after the old 18:00 went by unfired, to 20:00.
    const edited = store.save(draft({ id: t.id, schedule: { kind: 'daily', time: '20:00' } }), at(2026, 11, 27, 19, 0))
    expect(edited.armedAt).toBe(at(2026, 11, 27, 19, 0))
    expect(dueAt(edited, at(2026, 11, 27, 19, 30))).toBeNull()
    expect(dueAt(edited, at(2026, 11, 27, 20, 0))).toBe(at(2026, 11, 27, 20, 0))
  })

  it('fired once: a "Uma vez" task past its instant saves edits that keep its date, and refuses a new past date', () => {
    const store = new TaskStore(db)
    const once = { kind: 'once', at: at(2026, 11, 27, 14, 0) } as const
    const t = store.save(draft({ schedule: once }), at(2026, 11, 27, 9, 0))
    store.pause(t.id)
    const later = at(2026, 11, 28, 9, 0)
    expect(store.save(draft({ id: t.id, name: 'Renomeada', schedule: once, active: false }), later).name).toBe('Renomeada')
    expect(() => store.save(draft({ id: t.id, schedule: { kind: 'once', at: at(2026, 11, 27, 15, 0) }, active: false }), later)).toThrow('Agenda inválida')
    // A new task never takes a past instant.
    expect(() => store.save(draft({ schedule: once }), later)).toThrow('Agenda inválida')
  })

  it('edit of the name alone keeps armedAt', () => {
    const store = new TaskStore(db)
    const t = store.save(draft(), NOW)
    expect(store.save(draft({ id: t.id, name: 'Outro' }), NOW + 60_000).armedAt).toBe(NOW)
  })

  it('deactivate: saving with Ativa off pauses the task, and reactivating rearms', () => {
    const store = new TaskStore(db)
    const t = store.save(draft(), at(2026, 11, 26, 12, 0))
    const paused = store.save(draft({ id: t.id, active: false }), at(2026, 11, 26, 13, 0))
    expect(store.get(t.id)!.active).toBe(false)
    expect(dueAt(paused, at(2026, 11, 28, 20, 0))).toBeNull()
    const back = store.save(draft({ id: t.id, active: true }), at(2026, 11, 28, 19, 0))
    expect(back.armedAt).toBe(at(2026, 11, 28, 19, 0))
    expect(dueAt(back, at(2026, 11, 28, 19, 30))).toBeNull()
  })

  it('runs newest first, only those of the task', () => {
    const store = new TaskStore(db)
    const a = store.save(draft(), NOW)
    const b = store.save(draft({ name: 'Outra' }), NOW)
    store.addRun({ taskId: a.id, sessionId: 's1', title: 'Relatório — 27/11 18:00', startedAt: 1000 })
    store.addRun({ taskId: b.id, sessionId: 's2', title: 'Outra — 27/11 18:00', startedAt: 2000 })
    store.addRun({ taskId: a.id, sessionId: 's3', title: 'Relatório — 28/11 18:00', startedAt: 3000 })
    expect(store.runs(a.id).map((r) => r.sessionId)).toEqual(['s3', 's1'])
    expect(store.lastRun(a.id)).toEqual({ taskId: a.id, sessionId: 's3', title: 'Relatório — 28/11 18:00', startedAt: 3000 })
    expect(store.sessions()).toEqual({ s1: a.id, s2: b.id, s3: a.id })
  })

  it('remove drops the task and its runs', () => {
    const store = new TaskStore(db)
    const a = store.save(draft(), NOW)
    const b = store.save(draft({ name: 'Outra' }), NOW)
    store.addRun({ taskId: a.id, sessionId: 's1', title: 'x', startedAt: 1 })
    store.remove(a.id)
    expect(store.list().map((t) => t.id)).toEqual([b.id])
    expect(store.runs(a.id)).toEqual([])
    expect(store.sessions()).toEqual({})
  })

  it('rearm, pause and setError update only their field', () => {
    const store = new TaskStore(db)
    const t = store.save(draft(), NOW)
    store.rearm(t.id, NOW + 5)
    store.setError(t.id, 'Relatório: pasta não encontrada')
    store.pause(t.id)
    expect(store.get(t.id)).toEqual({ ...t, armedAt: NOW + 5, lastError: 'Relatório: pasta não encontrada', active: false })
  })

  it('a broken stored schedule reads as manual and paused', () => {
    const store = new TaskStore(db)
    const t = store.save(draft(), NOW)
    db.prepare('UPDATE scheduled_tasks SET schedule = ? WHERE id = ?').run('{oops', t.id)
    expect(store.get(t.id)).toMatchObject({ schedule: { kind: 'manual' }, active: false })
  })
})
