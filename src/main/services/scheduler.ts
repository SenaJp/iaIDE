import { type ScheduledTask, dueAt, nextRunAt, runTitle } from '@shared/tasks'
import type { PtyInfo } from '@shared/types'
import type { TaskStore } from './taskStore'

/** Longest sleep between checks: a clock change or a Mac waking from sleep is noticed within a minute. */
export const MAX_SLEEP_MS = 60_000

/** Chat a notification click opens. */
export interface RunTarget {
  sessionId: string
  cwd: string
  taskId: string
}

export interface SchedulerDeps {
  now: () => number
  store: TaskStore
  dirExists: (p: string) => boolean
  /** The chat of a run is still working or waiting for the user. */
  isBusy: (sessionId: string) => boolean
  /** Opens Claude in the task's folder with its prompt; throws when it cannot start. */
  launch: (task: ScheduledTask) => PtyInfo
  /** Gives the run's chat its title. */
  rename: (sessionId: string, title: string) => void
  notify: (title: string, target: RunTarget | null) => void
  /** The "Notificações" switch in Preferências; off = task notifications are not shown either. */
  notificationsOn: () => boolean
  /** A run opened a terminal; `focus` = show it (a "Rodar agora"). */
  emit: (taskId: string, pty: PtyInfo, focus: boolean) => void
  /** Tasks or runs changed. */
  changed: () => void
}

/** Fires scheduled tasks from the main process, where timers keep running with the window closed. */
export class SchedulerService {
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private d: SchedulerDeps) {}

  /** Runs what came due while the app was closed (once per task), then waits for the next time. */
  start(): void {
    this.tick()
  }

  /** A task was saved or removed: wait for the new next time. */
  changed(): void {
    this.schedule()
  }

  /** "Rodar agora": runs any task at once, paused or manual too, and shows it; throws when it cannot start. */
  runNow(id: string): void {
    const task = this.d.store.get(id)
    if (!task) throw new Error('Tarefa não encontrada')
    const error = this.run(task, false)
    if (error) throw new Error(error)
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private tick(): void {
    const now = this.d.now()
    for (const task of this.d.store.list()) if (dueAt(task, now) !== null) this.run(task, true)
    this.schedule()
  }

  private schedule(): void {
    this.dispose()
    const nexts = this.d.store
      .list()
      .filter((t) => t.active)
      .map((t) => nextRunAt(t.schedule, t.armedAt))
      .filter((n): n is number => n !== null)
    if (!nexts.length) return
    const wait = Math.min(Math.max(0, Math.min(...nexts) - this.d.now()), MAX_SLEEP_MS)
    this.timer = setTimeout(() => this.tick(), wait)
  }

  /** One run of a task; `scheduled` = fired by its schedule (rearms, may skip, notifies). Returns the error, if any. */
  private run(task: ScheduledTask, scheduled: boolean): string | null {
    const { store } = this.d
    const now = this.d.now()
    if (scheduled) store.rearm(task.id, now)
    if (!this.d.dirExists(task.cwd)) return this.fail(task, `${task.name}: pasta não encontrada`, scheduled)
    if (scheduled) {
      const last = store.lastRun(task.id)
      if (last && this.d.isBusy(last.sessionId)) {
        this.notify(`${task.name} ainda em execução — horário pulado`, null)
        return null
      }
    }
    let pty: PtyInfo
    try {
      pty = this.d.launch(task)
    } catch (e) {
      return this.fail(task, `${task.name}: ${e instanceof Error ? e.message : String(e)}`, scheduled)
    }
    const sessionId = pty.sessionId!
    const title = runTitle(task.name, now)
    this.d.rename(sessionId, title)
    store.addRun({ taskId: task.id, sessionId, title, startedAt: now })
    store.setError(task.id, null)
    if (scheduled && task.schedule.kind === 'once') store.pause(task.id)
    this.d.emit(task.id, pty, !scheduled)
    if (scheduled) this.notify(`Tarefa iniciada: ${task.name}`, { sessionId, cwd: task.cwd, taskId: task.id })
    this.d.changed()
    return null
  }

  private notify(title: string, target: RunTarget | null): void {
    if (this.d.notificationsOn()) this.d.notify(title, target)
  }

  private fail(task: ScheduledTask, message: string, scheduled: boolean): string {
    this.d.store.setError(task.id, message)
    if (scheduled) this.notify(message, null)
    this.d.changed()
    return message
  }
}
