// Scheduled tasks: a prompt run by Claude in a folder on a schedule. Pure rules, in the machine's local time.

export type TaskSchedule =
  | { kind: 'daily'; time: string }
  /** `days`: 0 = domingo … 6 = sábado. */
  | { kind: 'weekly'; days: number[]; time: string }
  /** `at`: epoch ms. */
  | { kind: 'once'; at: number }
  | { kind: 'manual' }

export interface ScheduledTask {
  id: string
  name: string
  cwd: string
  prompt: string
  schedule: TaskSchedule
  skipPermissions: boolean
  active: boolean
  createdAt: number
  /** The schedule counts from here: set on create, schedule edit, reactivation and every fire, skip or error. */
  armedAt: number
  lastError: string | null
}

export type TaskDraft = Omit<ScheduledTask, 'id' | 'createdAt' | 'armedAt' | 'lastError'> & { id?: string }

export interface TaskRun {
  taskId: string
  sessionId: string
  title: string
  startedAt: number
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

/** "HH:MM" as [hours, minutes]; null when not a valid time of day. */
export function parseTime(time: string): [number, number] | null {
  const m = TIME.exec(time)
  return m ? [Number(m[1]), Number(m[2])] : null
}

/** `after`'s day plus `days`, at `hm`, local time. */
function onDay(after: number, days: number, hm: [number, number]): Date {
  const d = new Date(after)
  d.setDate(d.getDate() + days)
  d.setHours(hm[0], hm[1], 0, 0)
  return d
}

/** First scheduled instant strictly after `after`; null for manual, a past "once" or a broken time. */
export function nextRunAt(schedule: TaskSchedule, after: number): number | null {
  if (schedule.kind === 'manual') return null
  if (schedule.kind === 'once') return schedule.at > after ? schedule.at : null
  const hm = parseTime(schedule.time)
  if (!hm) return null
  for (let i = 0; i <= 7; i++) {
    const d = onDay(after, i, hm)
    if (d.getTime() <= after) continue
    if (schedule.kind === 'daily' || schedule.days.includes(d.getDay())) return d.getTime()
  }
  return null
}

/** The scheduled instant a task owes a run for, or null: active, and its first run after `armedAt` has come. */
export function dueAt(task: ScheduledTask, now: number): number | null {
  if (!task.active) return null
  const next = nextRunAt(task.schedule, task.armedAt)
  return next !== null && next <= now ? next : null
}
