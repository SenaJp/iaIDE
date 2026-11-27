import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import { type ScheduledTask, type TaskDraft, type TaskRun, type TaskSchedule, validateTask } from '@shared/tasks'
import type { Db } from '../db'

export const isDir = (p: string): boolean => {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

/** A stored schedule; a broken one reads as manual (and the row as paused) so it never fires by itself. */
function parseSchedule(json: string): TaskSchedule | null {
  try {
    const s = JSON.parse(json) as TaskSchedule
    return s && typeof s === 'object' && ['daily', 'weekly', 'once', 'manual'].includes(s.kind) ? s : null
  } catch {
    return null
  }
}

function toTask(r: Record<string, unknown>): ScheduledTask {
  const schedule = parseSchedule(r.schedule as string)
  return {
    id: r.id as string,
    name: r.name as string,
    cwd: r.cwd as string,
    prompt: r.prompt as string,
    schedule: schedule ?? { kind: 'manual' },
    skipPermissions: r.skip_permissions === 1,
    active: schedule !== null && r.active === 1,
    createdAt: r.created_at as number,
    armedAt: r.armed_at as number,
    lastError: (r.last_error as string | null) ?? null
  }
}

function toRun(r: Record<string, unknown>): TaskRun {
  return { taskId: r.task_id as string, sessionId: r.session_id as string, title: r.title as string, startedAt: r.started_at as number }
}

/** Scheduled tasks and the chats their runs opened, in the app's database. Folders are only checked, never touched. */
export class TaskStore {
  constructor(
    private db: Db,
    private dirExists: (p: string) => boolean = isDir
  ) {}

  list(): ScheduledTask[] {
    return (this.db.prepare('SELECT * FROM scheduled_tasks ORDER BY created_at').all() as Record<string, unknown>[]).map(toTask)
  }

  get(id: string): ScheduledTask | null {
    const r = this.db.prepare('SELECT * FROM scheduled_tasks WHERE id = ?').get(id) as Record<string, unknown> | undefined
    return r ? toTask(r) : null
  }

  /**
   * Creates or updates a task; throws the spec's message for an invalid draft. The schedule counts from `now`
   * on create, on a schedule change and on reactivation, so none of them fires for a time already gone.
   */
  save(draft: TaskDraft, now: number): ScheduledTask {
    const prev = draft.id ? this.get(draft.id) : null
    if (draft.id && !prev) throw new Error('Tarefa não encontrada')
    const error = validateTask(draft, now, this.dirExists, prev?.schedule)
    if (error) throw new Error(error)
    const rearm = !prev || JSON.stringify(prev.schedule) !== JSON.stringify(draft.schedule) || (draft.active && !prev.active)
    const task: ScheduledTask = {
      id: prev?.id ?? randomUUID(),
      name: draft.name.trim(),
      cwd: draft.cwd,
      prompt: draft.prompt,
      schedule: draft.schedule,
      skipPermissions: draft.skipPermissions,
      active: draft.active,
      createdAt: prev?.createdAt ?? now,
      armedAt: rearm ? now : prev!.armedAt,
      lastError: prev?.lastError ?? null
    }
    this.db
      .prepare(
        `INSERT INTO scheduled_tasks(id, name, cwd, prompt, schedule, skip_permissions, active, created_at, armed_at, last_error)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, cwd = excluded.cwd, prompt = excluded.prompt, schedule = excluded.schedule,
           skip_permissions = excluded.skip_permissions, active = excluded.active, armed_at = excluded.armed_at`
      )
      .run(task.id, task.name, task.cwd, task.prompt, JSON.stringify(task.schedule), task.skipPermissions ? 1 : 0, task.active ? 1 : 0, task.createdAt, task.armedAt, task.lastError)
    return task
  }

  /** The task and its runs; the chats themselves stay with Claude. */
  remove(id: string): void {
    this.db.prepare('DELETE FROM scheduled_tasks WHERE id = ?').run(id)
  }

  /** The schedule counts from `now`: after a run, a skip or an error. */
  rearm(id: string, now: number): void {
    this.db.prepare('UPDATE scheduled_tasks SET armed_at = ? WHERE id = ?').run(now, id)
  }

  pause(id: string): void {
    this.db.prepare('UPDATE scheduled_tasks SET active = 0 WHERE id = ?').run(id)
  }

  setError(id: string, message: string | null): void {
    this.db.prepare('UPDATE scheduled_tasks SET last_error = ? WHERE id = ?').run(message, id)
  }

  addRun(run: TaskRun): void {
    this.db.prepare('INSERT INTO task_runs(session_id, task_id, title, started_at) VALUES(?, ?, ?, ?)').run(run.sessionId, run.taskId, run.title, run.startedAt)
  }

  /** Every run of a task, newest first. */
  runs(taskId: string): TaskRun[] {
    return (this.db.prepare('SELECT * FROM task_runs WHERE task_id = ? ORDER BY started_at DESC').all(taskId) as Record<string, unknown>[]).map(toRun)
  }

  lastRun(taskId: string): TaskRun | null {
    return this.runs(taskId)[0] ?? null
  }

  /** Session id → task id of every run, so a task's chat opens on its task screen. */
  sessions(): Record<string, string> {
    const rows = this.db.prepare('SELECT session_id, task_id FROM task_runs').all() as { session_id: string; task_id: string }[]
    return Object.fromEntries(rows.map((r) => [r.session_id, r.task_id]))
  }
}
