// Sidebar chat list and card display rules, kept pure so they are unit-tested (the renderer has no DOM tests).
import { type Pending, chatVisible, inside, pendingOf, sortChats } from './attention'
import type { LiveStatus, SessionSummary } from './types'
import { backgroundOnly, liveLabel } from './waitReason'

/** `lastAt` of a chat that has not written its transcript yet (e.g. right after /clear): the newest one. */
export const NEW_CHAT_AT = Number.MAX_SAFE_INTEGER

/** Title of an in-flight chat the sidebar query did not return (running-only filter). */
export const IN_FLIGHT_TITLE = 'Conversa em andamento'

/** Chat the running-only filter keeps: Claude working (in the turn or only in the background), waiting for the user, or a reply not seen yet. */
export function inFlight(live: LiveStatus | undefined, seenAt: number | undefined): boolean {
  return live?.state === 'running' || backgroundOnly(live) || pendingOf(live, seenAt) !== null
}

/** Worktree a chat belongs to: the innermost of `worktrees` holding its cwd (a worktree can sit inside the repo, e.g. `.claude/worktrees/x`). */
export function ownerPath(cwd: string, worktrees: string[]): string | null {
  let best: string | null = null
  for (const p of worktrees) if (inside(cwd, [p]) && (best === null || p.length > best.length)) best = p
  return best
}

/** Some chat owned by one of `paths` is in flight; `worktrees` = every listed worktree path, to find each chat's owner. */
export function pathInFlight(live: Record<string, LiveStatus>, seen: Record<string, number>, paths: string[], worktrees: string[]): boolean {
  return Object.values(live).some((s) => inFlight(s, seen[s.sessionId]) && paths.includes(ownerPath(s.cwd, worktrees) ?? ''))
}

/**
 * Whether the running-only filter hides a sidebar group (a project's worktrees, or one worktree): none of `paths` has a chat in flight
 * and none is the worktree being viewed (`viewing`), which stays while it is on screen.
 */
export function filterHides(o: {
  runningOnly: boolean
  live: Record<string, LiveStatus>
  seen: Record<string, number>
  paths: string[]
  worktrees: string[]
  viewing: string | null
}): boolean {
  if (!o.runningOnly || (o.viewing !== null && o.paths.includes(o.viewing))) return false
  return !pathInFlight(o.live, o.seen, o.paths, o.worktrees)
}

/** Label of the eye button that toggles the running-only filter. */
export function runningFilterLabel(on: boolean): string {
  return on ? 'Mostrar todos os chats' : 'Mostrar só chats em execução'
}

export interface ChatEntry {
  sessionId: string
  title: string
  lastAt: number
  ptyId: string | null
  pinned: boolean
  /** Has a transcript in the index (pin/rename/delete only apply then). */
  indexed: boolean
  pending: Pending
}

/**
 * Chats of a worktree: waiting, unread, pinned, then by last interaction (transcript writes + live hook events), newest first.
 * Open tabs, pinned and pending chats are always listed; other past conversations only for the worktree being viewed.
 * `runningOnly` lists only in-flight chats owned by its `path` (see `ownerPath`), adding live ones the query did not return,
 * plus `keep` (the chat of the tab on screen) so it does not vanish once seen.
 */
export function chatEntries(o: {
  sessions: Pick<SessionSummary, 'id' | 'title' | 'lastAt' | 'pinnedAt'>[]
  open: { sessionId: string; ptyId: string }[]
  live: Record<string, LiveStatus>
  seen: Record<string, number>
  active: boolean
  runningOnly?: { path: string; worktrees: string[]; keep: string | null }
}): ChatEntry[] {
  const byId = new Map<string, ChatEntry>()
  const pendingFor = (id: string): Pending => pendingOf(o.live[id], o.seen[id])
  const running = (id: string): boolean => inFlight(o.live[id], o.seen[id])
  const ro = o.runningOnly
  const owned = (st: LiveStatus | undefined): boolean => !!ro && !!st && ownerPath(st.cwd, ro.worktrees) === ro.path
  const mine = (id: string): boolean => running(id) && owned(o.live[id])
  for (const s of o.sessions) {
    const pinned = s.pinnedAt !== null
    const visible = ro ? mine(s.id) || s.id === ro.keep : chatVisible({ active: o.active, pinned, open: o.open.some((t) => t.sessionId === s.id), pending: pendingFor(s.id) })
    if (!visible) continue
    byId.set(s.id, { sessionId: s.id, title: s.title, lastAt: s.lastAt, ptyId: null, pinned, indexed: true, pending: pendingFor(s.id) })
  }
  if (ro) {
    for (const st of Object.values(o.live)) {
      if (byId.has(st.sessionId) || !mine(st.sessionId)) continue
      byId.set(st.sessionId, { sessionId: st.sessionId, title: IN_FLIGHT_TITLE, lastAt: st.at, ptyId: null, pinned: false, indexed: false, pending: pendingFor(st.sessionId) })
    }
  }
  for (const t of o.open) {
    if (ro && !running(t.sessionId) && t.sessionId !== ro.keep) continue
    const base = byId.get(t.sessionId) ?? { sessionId: t.sessionId, title: 'Nova conversa', lastAt: NEW_CHAT_AT, pinned: false, indexed: false, pending: pendingFor(t.sessionId) }
    byId.set(t.sessionId, { ...base, ptyId: t.ptyId })
  }
  return sortChats([...byId.values()].map((c) => ({ ...c, lastAt: c.lastAt === NEW_CHAT_AT ? c.lastAt : Math.max(c.lastAt, o.live[c.sessionId]?.at ?? 0) })))
}

/** `tone` colors the status text; `edge` colors the card's left edge (null = transparent). */
export interface ChatCardView {
  status: string | null
  tone: 'wait' | 'run' | 'idle' | null
  edge: 'wait' | 'unread' | 'run' | 'idle' | null
  time: string
  active: boolean
}

/** What a sidebar card shows for a chat; `ago` formats the relative time. */
export function chatCard(c: ChatEntry, live: LiveStatus | undefined, activePty: string | null, ago: (ms: number) => string): ChatCardView {
  const time = c.lastAt === NEW_CHAT_AT ? 'nova' : ago(c.lastAt)
  const active = c.ptyId !== null && c.ptyId === activePty
  const view = (status: string | null, tone: ChatCardView['tone'], edge: ChatCardView['edge']): ChatCardView => ({ status, tone, edge, time, active })
  const label = liveLabel(live, c.pending)
  if (c.pending === 'waiting') return view(label?.text ?? 'Aguardando você', 'wait', 'wait')
  if (c.pending === 'unread') return view(label?.text ?? 'Nova resposta', 'run', 'unread')
  if (live?.state === 'running' || backgroundOnly(live)) return view(label!.text, 'run', 'run')
  if (c.ptyId) return view(live?.state === 'idle' ? label!.text : 'Parado', 'idle', 'idle')
  return view(null, null, null)
}
