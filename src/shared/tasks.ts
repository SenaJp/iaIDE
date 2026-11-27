// Scheduled tasks: a prompt run by Claude in a folder on a schedule. Pure rules, in the machine's local time.
import type { LiveState } from './types'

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

export const NAME_MAX = 60
export const PROMPT_MAX = 20000

/** Characters as the user counts them: an emoji is one, not two UTF-16 units. */
const chars = (s: string): number => [...s].length

/**
 * The spec's message for the first invalid field, or null when the draft can be saved. `previous` = the saved
 * schedule: a "once" left as it was may lie in the past (it already ran), so the task can still be edited.
 */
export function validateTask(draft: TaskDraft, now: number, dirExists: (p: string) => boolean, previous?: TaskSchedule): string | null {
  const name = draft.name.trim()
  if (!name || chars(name) > NAME_MAX) return `Nome deve ter de 1 a ${NAME_MAX} caracteres`
  if (!draft.prompt.trim() || chars(draft.prompt) > PROMPT_MAX) return `Prompt deve ter de 1 a ${PROMPT_MAX} caracteres`
  if (!dirExists(draft.cwd)) return 'Pasta não encontrada'
  const unchanged = previous !== undefined && JSON.stringify(previous) === JSON.stringify(draft.schedule)
  if (!validSchedule(draft.schedule, now, unchanged)) return 'Agenda inválida'
  return null
}

function validSchedule(s: TaskSchedule, now: number, unchanged: boolean): boolean {
  switch (s.kind) {
    case 'manual':
      return true
    case 'once':
      return Number.isFinite(s.at) && (unchanged || s.at > now)
    case 'daily':
      return parseTime(s.time) !== null
    case 'weekly':
      return parseTime(s.time) !== null && s.days.length > 0 && s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  }
}

const pad = (n: number): string => String(n).padStart(2, '0')
const dayMonth = (d: Date): string => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
const hourMinute = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** Title of the chat a run opens: "<nome> — dd/mm HH:MM". */
export function runTitle(name: string, at: number): string {
  const d = new Date(at)
  return `${name.trim()} — ${dayMonth(d)} ${hourMinute(d)}`
}

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** What the sidebar row says about when a task runs. */
export function scheduleLabel(task: Pick<ScheduledTask, 'schedule' | 'active'>): string {
  if (!task.active) return 'Pausada'
  const s = task.schedule
  switch (s.kind) {
    case 'manual':
      return 'Manual'
    case 'once': {
      const d = new Date(s.at)
      return `${dayMonth(d)} ${hourMinute(d)}`
    }
    case 'daily':
      return `Todo dia ${s.time}`
    case 'weekly':
      return `${[...s.days].sort((a, b) => a - b).map((d) => WEEKDAYS[d]).join(', ')} ${s.time}`
  }
}

/** Runs under a task in the sidebar: the newest `limit`, newest first, and whether there are more. */
export function sidebarRuns(runs: TaskRun[], limit = 3): { shown: TaskRun[]; more: boolean } {
  const sorted = [...runs].sort((a, b) => b.startedAt - a.startedAt)
  return { shown: sorted.slice(0, limit), more: sorted.length > limit }
}

/** Epoch ms as a `datetime-local` value, local time. */
export function toLocalInput(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${hourMinute(d)}`
}

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

/** A `datetime-local` value as epoch ms, local time; null when empty or malformed. */
export function fromLocalInput(v: string): number | null {
  const m = LOCAL_INPUT.exec(v)
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1).map(Number)
  return new Date(y, mo - 1, d, h, mi).getTime()
}

/** The native confirm shown by "Excluir tarefa". */
export function deleteConfirmMessage(name: string): string {
  return `Excluir a tarefa ${name}? As conversas já criadas continuam no Claude.`
}

/** A run still in flight: its chat is working or waiting for the user, so the next scheduled time is skipped. */
export function isBusyState(state: LiveState | undefined): boolean {
  return state === 'running' || state === 'waiting'
}

export type ChatDestination = { kind: 'task'; id: string } | { kind: 'worktree'; path: string }

/** Where a chat opens: a task run on its task's screen (whatever its folder), any other chat in its worktree. */
export function chatDestination(sessionId: string, cwd: string, taskSessions: Record<string, string>, worktreeOf: (cwd: string) => string): ChatDestination {
  const id = taskSessions[sessionId]
  return id ? { kind: 'task', id } : { kind: 'worktree', path: worktreeOf(cwd) }
}

/** What opening a chat does: show its open tab (`key` = the folder its tabs are under), or resume it in a new one. */
export type ChatOpening =
  | { kind: 'tab'; view: ChatDestination; key: string; ptyId: string }
  | { kind: 'resume'; view: ChatDestination; cwd: string; sessionId: string }

/** A chat with a live tab is shown there; an ended one is resumed - a task run on its task screen, in the task folder. */
export function chatOpening(
  c: { sessionId: string; cwd: string; ptyId: string | null },
  taskSessions: Record<string, string>,
  worktreeOf: (cwd: string) => string
): ChatOpening {
  const view = chatDestination(c.sessionId, c.cwd, taskSessions, worktreeOf)
  const folder = view.kind === 'task' ? c.cwd : view.path
  return c.ptyId ? { kind: 'tab', view, key: folder, ptyId: c.ptyId } : { kind: 'resume', view, cwd: folder, sessionId: c.sessionId }
}
