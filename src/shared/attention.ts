// Pending chats and how each attention event reaches the user. Pure rules shared by main and renderer.
import type { LiveStatus } from './types'
import { textWait, waitBody, type WaitReason } from './waitReason'

/** `waiting` = Claude asks for permission or input; `unread` = it finished its turn and the chat was not seen since. */
export type Pending = 'waiting' | 'unread' | null

/** `attention` = Claude needs the user: hook `Notification` (not the idle reminder) or a question tool. A finished turn announces nothing. */
export type AttentionKind = 'attention'

/** Tools that stop the turn until the user answers; Claude Code fires no `Notification` for them, only `PreToolUse`. */
export const QUESTION_TOOLS = ['AskUserQuestion', 'ExitPlanMode'] as const

export function isQuestionTool(toolName: string | null | undefined): boolean {
  return (QUESTION_TOOLS as readonly string[]).includes(toolName ?? '')
}

/** `cleanup` = iaIDE removed a merged worktree: a record for the center, never an interruption. */
export type InboxKind = AttentionKind | 'cleanup'

/** One event shown as a toast and kept in the notification center. */
export interface AttentionItem {
  id: string
  /** '' for `cleanup`: there is no chat to open. */
  sessionId: string
  cwd: string
  kind: InboxKind
  /** Worktree title, 'Claude', or the project name for `cleanup`. */
  title: string
  body: string
  at: number
  read: boolean
}

/** The `notifications` preferences the routing reads. `sounds` holds each event's sound choice ('none' = no app sound). */
export interface AttentionPrefs {
  /** Desktop (system) notifications. */
  enabled: boolean
  onAttention: boolean
  /** System sound of an attention notification. */
  sound: boolean
  whenFocused: boolean
  dockBounce: boolean
  toasts: boolean
  center: boolean
  appSound: boolean
  sounds: Record<AttentionKind, string>
}

export interface AttentionRoute {
  desktop: boolean
  desktopSilent: boolean
  bounce: boolean
  toast: boolean
  center: boolean
  appSound: boolean
}

export const INBOX_MAX = 50
export const TOASTS_MAX = 3

/** `seenAt` = last time the chat was the active tab of the open worktree with the window focused. */
export function pendingOf(status: LiveStatus | undefined, seenAt: number | undefined): Pending {
  if (!status) return null
  if (status.state === 'waiting') return 'waiting'
  if (status.state === 'idle' && status.lastEvent === 'Stop' && status.at > (seenAt ?? 0)) return 'unread'
  return null
}

/** `cwd` is one of `paths` or inside one of them. */
export const inside = (cwd: string, paths: string[]): boolean => paths.some((p) => cwd === p || cwd.startsWith(p + '/'))

/**
 * Session of the chat on screen: the active tab (or, with none picked, the last one, as the tab bar shows)
 * of the worktree being viewed, only while the window has focus.
 */
export function viewedSession(
  view: { kind: string; path?: string },
  activePty: Record<string, string | null>,
  terminals: { ptyId: string; cwd: string; sessionId: string | null }[],
  focused: boolean
): string | null {
  if (!focused || view.kind !== 'worktree' || !view.path) return null
  const tabs = terminals.filter((t) => t.cwd === view.path)
  const tab = tabs.find((t) => t.ptyId === activePty[view.path!]) ?? tabs[tabs.length - 1]
  return tab?.sessionId ?? null
}

/** Pending counts over every live session, or only those inside `paths` (worktree roots). */
export function pendingSummary(live: Record<string, LiveStatus>, seen: Record<string, number>, paths?: string[]): { waiting: number; unread: number } {
  const sum = { waiting: 0, unread: 0 }
  for (const s of Object.values(live)) {
    if (paths && !inside(s.cwd, paths)) continue
    const p = pendingOf(s, seen[s.sessionId])
    if (p) sum[p]++
  }
  return sum
}

/** Chip shown in place of the time on a pending chat row. */
export function chatBadge(p: Pending): { label: string; tone: 'wait' | 'run' } | null {
  if (p === 'waiting') return { label: 'Aguardando você', tone: 'wait' }
  if (p === 'unread') return { label: 'Nova resposta', tone: 'run' }
  return null
}

/** Past chats are listed only for the worktree being viewed; pinned, open and pending ones always. */
export function chatVisible(c: { active: boolean; pinned: boolean; open: boolean; pending: Pending }): boolean {
  return c.active || c.pinned || c.open || c.pending !== null
}

const RANK = (c: { pending: Pending; pinned: boolean }): number => (c.pending === 'waiting' ? 3 : c.pending === 'unread' ? 2 : c.pinned ? 1 : 0)

/** Waiting first, then unread, then pinned, then most recent. Returns a new array. */
export function sortChats<T extends { pending: Pending; pinned: boolean; lastAt: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => RANK(b) - RANK(a) || b.lastAt - a.lastAt)
}

/** A live event of the chat on screen is seen as it lands, so a Stop while looking at it never turns unread. */
export function seenOnLive(seen: Record<string, number>, viewing: string | null, status: LiveStatus): Record<string, number> {
  if (status.sessionId !== viewing) return seen
  return { ...seen, [status.sessionId]: Math.max(seen[status.sessionId] ?? 0, status.at) }
}

/**
 * What a hook event announces: permission prompts and questions do, and so does a turn that ends waiting for the
 * user (`wait`, from its last message); the idle reminder and a plain finished turn do not.
 */
export function attentionKind(event: string, notificationType: string | null, toolName: string | null = null, wait: WaitReason | null = null): AttentionKind | null {
  if (event === 'Stop') return wait ? 'attention' : null
  if (event === 'Notification') return notificationType === 'idle_prompt' ? null : 'attention'
  return event === 'PreToolUse' && isQuestionTool(toolName) ? 'attention' : null
}

/** The hook fields the announcement reads. */
export interface AttentionEvent {
  event: string
  notificationType: string | null
  toolName: string | null
  message: string | null
  lastMessage: string | null
}

/**
 * What a hook event announces, given the live status it produced, or null. A Stop announces only what its own text
 * asks: a wait it keeps from an earlier turn (Claude woke up on a background task) was announced already.
 */
export function attentionOf(ev: AttentionEvent, status: LiveStatus): { kind: AttentionKind; body: string } | null {
  const wait = ev.event === 'Stop' && !textWait(ev.lastMessage) ? null : status.wait
  const kind = attentionKind(ev.event, ev.notificationType, ev.toolName, wait)
  return kind ? { kind, body: attentionBody(ev.event, ev.toolName, ev.message, wait) } : null
}

/** Text of an attention notification. */
export function attentionBody(event: string, toolName: string | null, message: string | null, wait: WaitReason | null = null): string {
  if (event === 'Stop' && wait) return waitBody(wait)
  if (event === 'PreToolUse' && toolName === 'AskUserQuestion') return 'Claude tem uma pergunta para você'
  if (event === 'PreToolUse' && toolName === 'ExitPlanMode') return 'Claude quer aprovar um plano'
  return message ?? 'Claude aguarda você'
}

/** Which channels an event goes to. `viewing` = the user is looking at that chat right now. */
/** `hasWindow` false (macOS window closed, app still running): no renderer to play the app's sound. */
export function routeAttention(kind: InboxKind, n: AttentionPrefs, ctx: { focused: boolean; viewing: boolean; hasWindow?: boolean }): AttentionRoute {
  const quiet = { desktop: false, desktopSilent: true, bounce: false, toast: false, center: false, appSound: false }
  if (kind === 'cleanup') return { ...quiet, center: n.center }
  if (!n.onAttention) return quiet
  const appSound = n.appSound && n.sounds[kind] !== 'none' && !ctx.viewing && ctx.hasWindow !== false
  return {
    desktop: n.enabled && (n.whenFocused || !ctx.focused),
    // One sound per event: the app's own when it plays; otherwise the system one.
    desktopSilent: appSound || !n.sound,
    bounce: n.dockBounce && !ctx.focused,
    toast: n.toasts && ctx.focused && !ctx.viewing,
    center: n.center && !ctx.viewing,
    appSound
  }
}

/** Number on the Dock icon: chats waiting for the user; a finished turn (unread) does not count. 0 shows none. */
export function badgeCount(s: { waiting: number; unread: number }, dockBadge: boolean): number {
  return dockBadge ? s.waiting : 0
}

export function toastMs(_kind: InboxKind): number {
  return 10_000
}

/** Toasts on screen, oldest first; a fourth drops the oldest. */
export function pushToast(list: AttentionItem[], item: AttentionItem): AttentionItem[] {
  return [...list, item].slice(-TOASTS_MAX)
}

/** Center items, newest first, stored unread, capped at 50. */
export function pushInbox(list: AttentionItem[], item: AttentionItem): AttentionItem[] {
  return [{ ...item, read: false }, ...list].slice(0, INBOX_MAX)
}

export function readInbox(list: AttentionItem[], sessionId: string): AttentionItem[] {
  return list.map((x) => (x.sessionId === sessionId && !x.read ? { ...x, read: true } : x))
}

/** Mark one item read: a `cleanup` item has no chat whose items could be read together. */
export function readInboxItem(list: AttentionItem[], id: string): AttentionItem[] {
  return list.map((x) => (x.id === id && !x.read ? { ...x, read: true } : x))
}

/** What clicking a center item does: a removed worktree (`cleanup`) has no chat to open, so it is only marked read. */
export function inboxClick(item: AttentionItem): 'read' | 'open-chat' {
  return item.kind === 'cleanup' ? 'read' : 'open-chat'
}

export function markAllRead(list: AttentionItem[]): AttentionItem[] {
  return list.map((x) => (x.read ? x : { ...x, read: true }))
}

export function unreadCount(list: AttentionItem[]): number {
  return list.filter((x) => !x.read).length
}
