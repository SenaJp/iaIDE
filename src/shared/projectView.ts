// Project view rules: which chats a project lists, how they are filtered, grouped and paged. Pure, so they are unit-tested (the renderer has no DOM tests).
import { inside, pendingOf, pendingSummary, sortChats } from './attention'
import { type ChatEntry, IN_FLIGHT_TITLE, NEW_CHAT_AT, filterHides, inFlight, ownerPath } from './chats'
import type { SidebarRow } from './principalBranch'
import type { LiveStatus, SessionSummary, Worktree } from './types'
import { backgroundOnly } from './waitReason'

/** Chats rendered per "Mostrar mais" step. */
export const PAGE_SIZE = 60

export interface ProjectChat extends ChatEntry {
  /** Worktree the chat belongs to (innermost holding its cwd); null when none of the project's does. */
  owner: string | null
  /** Transcript messages; null for a chat not in the index yet. */
  messageCount: number | null
  /** Running, waiting, unread or working only in the background (`inFlight`). */
  flight: boolean
  /** Claude working on it: in the turn or only in the background. */
  running: boolean
  /** In flight or with an open tab: the "Em andamento" group. */
  inProgress: boolean
}

/**
 * Every chat of a project: indexed sessions under its worktrees, open chat tabs (also without a transcript yet),
 * and in-flight live chats the index does not have yet. Waiting, unread, pinned, then latest interaction first.
 */
export function projectChats(o: {
  sessions: Pick<SessionSummary, 'id' | 'title' | 'lastAt' | 'pinnedAt' | 'cwd' | 'messageCount'>[]
  /** Chat tabs open in the project's worktrees, with the folder each runs in. */
  open: { sessionId: string; ptyId: string; cwd: string }[]
  live: Record<string, LiveStatus>
  seen: Record<string, number>
  /** Paths of the project's worktrees. */
  worktrees: string[]
}): ProjectChat[] {
  const byId = new Map<string, ProjectChat>()
  const make = (id: string, base: { title: string; lastAt: number; pinned: boolean; indexed: boolean; cwd: string | null; messageCount: number | null }): ProjectChat => {
    const st = o.live[id]
    const pending = pendingOf(st, o.seen[id])
    const flight = inFlight(st, o.seen[id])
    return {
      sessionId: id,
      title: base.title,
      lastAt: base.lastAt,
      ptyId: null,
      pinned: base.pinned,
      indexed: base.indexed,
      pending,
      owner: base.cwd === null ? null : ownerPath(base.cwd, o.worktrees),
      messageCount: base.messageCount,
      flight,
      running: st?.state === 'running' || backgroundOnly(st),
      inProgress: flight
    }
  }
  for (const s of o.sessions) {
    byId.set(s.id, make(s.id, { title: s.title, lastAt: s.lastAt, pinned: s.pinnedAt !== null, indexed: true, cwd: s.cwd, messageCount: s.messageCount }))
  }
  for (const st of Object.values(o.live)) {
    if (byId.has(st.sessionId) || !inFlight(st, o.seen[st.sessionId]) || ownerPath(st.cwd, o.worktrees) === null) continue
    byId.set(st.sessionId, make(st.sessionId, { title: IN_FLIGHT_TITLE, lastAt: st.at, pinned: false, indexed: false, cwd: st.cwd, messageCount: null }))
  }
  for (const t of o.open) {
    const base =
      byId.get(t.sessionId) ??
      make(t.sessionId, { title: 'Nova conversa', lastAt: NEW_CHAT_AT, pinned: false, indexed: false, cwd: t.cwd, messageCount: null })
    byId.set(t.sessionId, { ...base, ptyId: t.ptyId, inProgress: true })
  }
  return sortChats(
    [...byId.values()].map((c) => ({ ...c, lastAt: c.lastAt === NEW_CHAT_AT ? c.lastAt : Math.max(c.lastAt, o.live[c.sessionId]?.at ?? 0) }))
  )
}

export type StatusFilter = 'all' | 'active' | 'pending' | 'pinned'

export interface ChatFilters {
  /** Worktree path; null = every worktree ("Todas"). */
  owner: string | null
  status: StatusFilter
  query: string
}

/** What "Limpar filtros" goes back to, and what a project view opens with. */
export const DEFAULT_FILTERS: ChatFilters = { owner: null, status: 'all', query: '' }

export const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'active', label: 'Ativos' },
  { id: 'pending', label: 'Aguardando' },
  { id: 'pinned', label: 'Fixados' }
]

/** Lowercase, without accents: "Ação" and "acao" match. */
const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const STATUS_TEST: Record<StatusFilter, (c: ProjectChat) => boolean> = {
  all: () => true,
  active: (c) => c.inProgress,
  pending: (c) => c.pending !== null,
  pinned: (c) => c.pinned
}

/** Worktree chip, status and title search, all at once; keeps the list order. */
export function filterChats<T extends ProjectChat>(list: T[], f: ChatFilters): T[] {
  const q = fold(f.query.trim())
  return list.filter((c) => (f.owner === null || c.owner === f.owner) && STATUS_TEST[f.status](c) && (q === '' || fold(c.title).includes(q)))
}

export type GroupKey = 'progress' | 'today' | 'yesterday' | 'week' | 'older'

export interface ChatGroup<T> {
  key: GroupKey
  label: string
  chats: T[]
}

const GROUP_LABEL: Record<GroupKey, string> = { progress: 'Em andamento', today: 'Hoje', yesterday: 'Ontem', week: 'Últimos 7 dias', older: 'Anteriores' }

/** Start of the local calendar day `days` before the one holding `now`. */
function dayStart(now: number, days: number): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - days)
  return d.getTime()
}

/** "Em andamento" first, then by local calendar day of `lastAt`; empty groups left out, each in `sortChats` order. */
export function chatGroups<T extends ProjectChat>(list: T[], now: number): ChatGroup<T>[] {
  const today = dayStart(now, 0)
  const yesterday = dayStart(now, 1)
  const week = dayStart(now, 6)
  const keyOf = (c: T): GroupKey =>
    c.inProgress ? 'progress' : c.lastAt >= today ? 'today' : c.lastAt >= yesterday ? 'yesterday' : c.lastAt >= week ? 'week' : 'older'
  const order: GroupKey[] = ['progress', 'today', 'yesterday', 'week', 'older']
  return order
    .map((key) => ({ key, label: GROUP_LABEL[key], chats: sortChats(list.filter((c) => keyOf(c) === key)) }))
    .filter((g) => g.chats.length > 0)
}

/** The first `limit` chats across the groups, and how many are left for "Mostrar mais". */
export function pageOf<T>(groups: ChatGroup<T>[], limit: number): { groups: ChatGroup<T>[]; shown: number; rest: number } {
  let left = limit
  const out: ChatGroup<T>[] = []
  let total = 0
  for (const g of groups) {
    total += g.chats.length
    if (left <= 0) continue
    out.push({ ...g, chats: g.chats.slice(0, left) })
    left -= g.chats.length
  }
  const shown = Math.min(limit, total)
  return { groups: out, shown, rest: total - shown }
}

/** "none": the project has no chat at all; "filtered": the filters leave none; null: there is a list. */
export function emptyState(total: number, visible: number): 'none' | 'filtered' | null {
  if (total === 0) return 'none'
  return visible === 0 ? 'filtered' : null
}

export type ChipView =
  | { kind: 'all'; count: number }
  | { kind: 'worktree'; wt: Worktree; principal: boolean; count: number; dot: 'wait' | 'run' | null }
  /** The principal branch with no folder: a dimmed chip that offers the checkout when the branch `exists`. */
  | { kind: 'missing'; branch: string; exists: boolean }

/** "Todas", then one chip per `principalRows` row; a worktree's dot: someone waiting, else something in flight, else none. */
export function worktreeChips(rows: SidebarRow[], chats: ProjectChat[]): ChipView[] {
  const chips: ChipView[] = [{ kind: 'all', count: chats.length }]
  for (const r of rows) {
    if (r.kind === 'missing') {
      chips.push({ kind: 'missing', branch: r.branch, exists: r.exists })
      continue
    }
    const mine = chats.filter((c) => c.owner === r.wt.path)
    const dot = mine.some((c) => c.pending === 'waiting') ? 'wait' : mine.some((c) => c.flight) ? 'run' : null
    chips.push({ kind: 'worktree', wt: r.wt, principal: r.principal, count: mine.length, dot })
  }
  return chips
}

export interface ProjectStats {
  chats: number
  worktrees: number
  running: number
  waiting: number
}

export function projectStats(chats: ProjectChat[], worktrees: number): ProjectStats {
  return {
    chats: chats.length,
    worktrees,
    running: chats.filter((c) => c.running).length,
    waiting: chats.filter((c) => c.pending === 'waiting').length
  }
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** "N chats · N worktrees", then "N rodando" and "N aguardando você" when above zero. */
export function statsLine(s: ProjectStats): string {
  return [
    plural(s.chats, 'chat', 'chats'),
    plural(s.worktrees, 'worktree', 'worktrees'),
    s.running > 0 && `${s.running} rodando`,
    s.waiting > 0 && `${s.waiting} aguardando você`
  ]
    .filter(Boolean)
    .join(' · ')
}

/** What a sidebar project plate shows: chats waiting or with a new reply (`waiting` colors the chip), and chats Claude works on with nothing pending. */
export function projectSignals(
  live: Record<string, LiveStatus>,
  seen: Record<string, number>,
  paths: string[]
): { pending: number; waiting: number; running: number } {
  const p = pendingSummary(live, seen, paths)
  const running = Object.values(live).filter(
    (s) => inside(s.cwd, paths) && pendingOf(s, seen[s.sessionId]) === null && (s.state === 'running' || backgroundOnly(s))
  ).length
  return { pending: p.waiting + p.unread, waiting: p.waiting, running }
}

/** The running-only filter hides a project with nothing in flight, except the active one (on screen or holding the worktree on screen). */
export function projectHidden(o: {
  runningOnly: boolean
  live: Record<string, LiveStatus>
  seen: Record<string, number>
  paths: string[]
  worktrees: string[]
  active: boolean
}): boolean {
  if (o.active) return false
  return filterHides({ runningOnly: o.runningOnly, live: o.live, seen: o.seen, paths: o.paths, worktrees: o.worktrees, viewing: null })
}

interface ViewLike {
  kind: string
  id?: string
  path?: string
}

/** Project whose plate shows as active: the project view's, or the one holding the worktree on screen. */
export function activeProjectId(view: ViewLike, worktrees: Record<string, Worktree[]>): string | null {
  if (view.kind === 'project') return view.id ?? null
  if (view.kind !== 'worktree') return null
  for (const [id, list] of Object.entries(worktrees)) if (list.some((w) => w.path === view.path)) return id
  return null
}

/** After worktree folders are removed: the worktree on screen (or one inside a removed folder) gives way to its project view. */
export function viewAfterRemoval<V extends ViewLike>(view: V, removed: string[], worktrees: Record<string, Worktree[]>): V | { kind: 'project'; id: string } | { kind: 'overview' } {
  if (view.kind !== 'worktree' || !view.path || !inside(view.path, removed)) return view
  const id = activeProjectId(view, worktrees)
  return id ? { kind: 'project', id } : { kind: 'overview' }
}

/** A project view whose project left the list gives way to the overview. */
export function viewAfterProjectRemoved<V extends ViewLike>(view: V, projectIds: string[]): V | { kind: 'overview' } {
  return view.kind === 'project' && !projectIds.includes(view.id ?? '') ? { kind: 'overview' } : view
}
