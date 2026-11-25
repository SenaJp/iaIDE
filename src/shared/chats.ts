// Sidebar chat list and card display rules, kept pure so they are unit-tested (the renderer has no DOM tests).
import { type Pending, chatVisible, inside, pendingOf, sortChats } from './attention'
import type { LiveStatus, SessionSummary } from './types'

/** `lastAt` of a chat that has not written its transcript yet (e.g. right after /clear): the newest one. */
export const NEW_CHAT_AT = Number.MAX_SAFE_INTEGER

/** Title of an in-flight chat the sidebar query did not return (running-only filter). */
export const IN_FLIGHT_TITLE = 'Conversa em andamento'

/** Chat the running-only filter keeps: Claude working, waiting for the user, or a reply not seen yet. */
export function inFlight(live: LiveStatus | undefined, seenAt: number | undefined): boolean {
  return live?.state === 'running' || pendingOf(live, seenAt) !== null
}

/** Some chat inside `paths` is in flight: with the running-only filter, worktrees and projects without one are hidden. */
export function pathInFlight(live: Record<string, LiveStatus>, seen: Record<string, number>, paths: string[]): boolean {
  return Object.values(live).some((s) => inside(s.cwd, paths) && inFlight(s, seen[s.sessionId]))
}

/** With the running-only filter on, whether a sidebar group (a project's worktrees, or one worktree) is hidden: none of `paths` has a chat in flight. */
export function filterHides(runningOnly: boolean, live: Record<string, LiveStatus>, seen: Record<string, number>, paths: string[]): boolean {
  return runningOnly && !pathInFlight(live, seen, paths)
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
 * `runningOnly` lists only in-flight chats, adding live ones of its `path` (the worktree) the query did not return.
 */
export function chatEntries(o: {
  sessions: Pick<SessionSummary, 'id' | 'title' | 'lastAt' | 'pinnedAt'>[]
  open: { sessionId: string; ptyId: string }[]
  live: Record<string, LiveStatus>
  seen: Record<string, number>
  active: boolean
  runningOnly?: { path: string }
}): ChatEntry[] {
  const byId = new Map<string, ChatEntry>()
  const pendingFor = (id: string): Pending => pendingOf(o.live[id], o.seen[id])
  const running = (id: string): boolean => inFlight(o.live[id], o.seen[id])
  for (const s of o.sessions) {
    const pinned = s.pinnedAt !== null
    const visible = o.runningOnly ? running(s.id) : chatVisible({ active: o.active, pinned, open: o.open.some((t) => t.sessionId === s.id), pending: pendingFor(s.id) })
    if (!visible) continue
    byId.set(s.id, { sessionId: s.id, title: s.title, lastAt: s.lastAt, ptyId: null, pinned, indexed: true, pending: pendingFor(s.id) })
  }
  if (o.runningOnly) {
    for (const st of Object.values(o.live)) {
      if (byId.has(st.sessionId) || !inside(st.cwd, [o.runningOnly.path]) || !running(st.sessionId)) continue
      byId.set(st.sessionId, { sessionId: st.sessionId, title: IN_FLIGHT_TITLE, lastAt: st.at, ptyId: null, pinned: false, indexed: false, pending: pendingFor(st.sessionId) })
    }
  }
  for (const t of o.open) {
    if (o.runningOnly && !running(t.sessionId)) continue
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
  if (c.pending === 'waiting') return view('Aguardando você', 'wait', 'wait')
  if (c.pending === 'unread') return view('Nova resposta', 'run', 'unread')
  if (live?.state === 'running') return view(live.lastTool ? `Rodando · ${live.lastTool}` : 'Rodando', 'run', 'run')
  if (c.ptyId) return view('Parado', 'idle', 'idle')
  return view(null, null, null)
}
