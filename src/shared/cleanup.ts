// "Limpar conversas e worktrees antigas": which chats go to the Trash and which worktrees go or stay. Pure rules shared by main and renderer.
import { type AttentionItem, type Pending, pendingOf } from './attention'
import type { LiveStatus } from './types'

export const DEFAULT_CLEANUP_DAYS = 7
export const MIN_CLEANUP_DAYS = 1
export const MAX_CLEANUP_DAYS = 3650
export const DAYS_ERROR = 'Informe um número inteiro de dias, de 1 a 3650'

const DAY_MS = 86_400_000

/** A stored `cleanupDays`: rounded and kept in 1–3650; anything but a finite number gives the default. */
export function clampCleanupDays(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return DEFAULT_CLEANUP_DAYS
  return Math.min(MAX_CLEANUP_DAYS, Math.max(MIN_CLEANUP_DAYS, Math.round(v)))
}

/** The dialog's "Mais de X dias" field: only a whole number of days in 1–3650. */
export function parseCleanupDays(text: string): { ok: true; days: number } | { ok: false; error: string } {
  const t = text.trim()
  const days = /^\d+$/.test(t) ? Number(t) : NaN
  return days >= MIN_CLEANUP_DAYS && days <= MAX_CLEANUP_DAYS ? { ok: true, days } : { ok: false, error: DAYS_ERROR }
}

/** Last activity strictly before now − days; exactly on the limit stays. */
export function isOld(lastAt: number, now: number, days: number): boolean {
  return lastAt < now - days * DAY_MS
}

/** Latest of the tip commit, the worktree's HEAD reflog and its newest chat; 0 when none is known. */
export function worktreeActivity(a: { commitAt: number | null; reflogAt: number | null; lastChatAt: number | null }): number {
  return Math.max(0, ...[a.commitAt, a.reflogAt, a.lastChatAt].filter((v): v is number => v !== null))
}

export type SkipReason = 'Alterações sem commit' | 'Commits fora da main' | 'Branch principal' | 'Contém outra worktree' | 'Terminal aberto' | 'Travada' | 'Sem branch'

export interface WorktreeFacts {
  isMain: boolean
  branch: string | null
  locked: boolean
  /** An iaIDE terminal is open inside it. */
  busy: boolean
  /** Tracked or untracked (not ignored) changes. */
  dirty: boolean
  /** The branch tip is in the main branch; false when the project has none. */
  merged: boolean
  /** Its branch is the project's main branch: always "merged", and `git branch -d` would delete main itself. */
  isMainBranch: boolean
  /** Another known worktree root sits inside its folder: `git worktree remove` would delete it too. */
  nested: boolean
}

/**
 * Some other known root (any project's worktree or repo) lies strictly inside `wtPath`. Removing the folder would
 * take that worktree, and its unsaved work, with it.
 */
export function containsOtherWorktree(wtPath: string, roots: string[]): boolean {
  return roots.some((r) => r !== wtPath && r.startsWith(wtPath + '/'))
}

/**
 * What the cleanup does with an old worktree. The main worktree never goes. Changes are checked first, so a dirty
 * worktree always carries "Alterações sem commit", which raises the notice. Then no branch (nothing to compare with
 * main; a detached worktree with commits of its own stays as "Sem branch", with no notice), then commits outside
 * main (notice), then the main branch checked out in it, then another worktree inside it, then an open terminal,
 * then a lock.
 */
export function worktreeVerdict(f: WorktreeFacts): 'remove' | { skip: SkipReason } | 'never' {
  if (f.isMain) return 'never'
  if (f.dirty) return { skip: 'Alterações sem commit' }
  if (!f.branch) return { skip: 'Sem branch' }
  if (!f.merged) return { skip: 'Commits fora da main' }
  if (f.isMainBranch) return { skip: 'Branch principal' }
  if (f.nested) return { skip: 'Contém outra worktree' }
  if (f.busy) return { skip: 'Terminal aberto' }
  if (f.locked) return { skip: 'Travada' }
  return 'remove'
}

/** The deepest of `roots` that is `cwd` or contains it (worktrees can be nested inside the main checkout). */
export function worktreeOf(cwd: string, roots: string[]): string | null {
  let best: string | null = null
  for (const r of roots) {
    if ((cwd === r || cwd.startsWith(r + '/')) && (!best || r.length > best.length)) best = r
  }
  return best
}

export interface ChatFacts {
  sessionId: string
  cwd: string
  lastAt: number
  pinned: boolean
  /** Has a tab open. */
  open: boolean
  pending: Pending
}

/**
 * Old chats that go to the Trash. Pinned, open, waiting and unread chats stay, and so do chats of a kept worktree:
 * the one whose root is the deepest of `roots` and `keptPaths` containing the chat's cwd.
 */
export function chatsToTrash<T extends ChatFacts>(chats: T[], o: { now: number; days: number; keptPaths: string[]; roots?: string[] }): T[] {
  const kept = new Set(o.keptPaths)
  const all = [...(o.roots ?? []), ...o.keptPaths]
  return chats.filter((c) => {
    if (c.pinned || c.open || c.pending || !isOld(c.lastAt, o.now, o.days)) return false
    const owner = worktreeOf(c.cwd, all)
    return !owner || !kept.has(owner)
  })
}

/** Reasons that mean code would be lost; only these raise a notification. */
export function isUnsavedWork(reason: SkipReason): boolean {
  return reason === 'Alterações sem commit' || reason === 'Commits fora da main'
}

export function skippedNotice(title: string, reason: SkipReason): { title: string; body: string } {
  return { title: `${title}: trabalho não salvo`, body: `${reason}. A limpeza não apagou esta worktree.` }
}

/** Where "Abrir chat" goes: the worktree's latest chat, or the worktree itself when it has none. */
export function chatTarget(latestChat: { sessionId: string } | null, wtPath: string): { kind: 'chat'; sessionId: string } | { kind: 'worktree'; path: string } {
  return latestChat ? { kind: 'chat', sessionId: latestChat.sessionId } : { kind: 'worktree', path: wtPath }
}

/**
 * Where an attention item's "Abrir chat" goes: its chat, else the worktree at `cwd` (a cleanup notice of a worktree
 * with no chat), else nowhere (the Preferências test toast), which hides the button.
 */
export function openTargetOf(item: { sessionId: string; cwd: string }): ReturnType<typeof chatTarget> | null {
  if (item.sessionId) return chatTarget({ sessionId: item.sessionId }, item.cwd)
  return item.cwd ? chatTarget(null, item.cwd) : null
}

export interface CleanupWorktree {
  projectId: string
  projectName: string
  path: string
  title: string
  branch: string | null
}

export interface CleanupRemoval extends CleanupWorktree {
  branch: string
}

export interface CleanupSkip extends CleanupWorktree {
  reason: SkipReason
  latestChat: { sessionId: string } | null
}

export interface CleanupPreview {
  days: number
  chats: { sessionId: string; title: string; worktreePath: string }[]
  remove: CleanupRemoval[]
  skipped: CleanupSkip[]
}

export interface CleanupResult {
  trashedChats: number
  /** `branchDeleted` = false when `git branch -d` refused and the branch stayed. */
  removed: (CleanupRemoval & { branchDeleted: boolean })[]
  skipped: CleanupSkip[]
}

/** "Limpar" needs a chat or a worktree to go; kept worktrees alone are nothing to do. */
export function canClean(p: CleanupPreview): boolean {
  return p.chats.length > 0 || p.remove.length > 0
}

/** "Limpar" is off while the days field is invalid, while the preview loads, and when the preview has nothing to clean. */
export function cleanBlocked(s: { valid: boolean; loading: boolean; preview: CleanupPreview | null }): boolean {
  return !s.valid || s.loading || !s.preview || !canClean(s.preview)
}

/** Waiting and unread chats the renderer knows of, sent with the preview and the run so the cleanup spares them. */
export function pendingSessions(live: Record<string, LiveStatus>, seen: Record<string, number>): Record<string, 'waiting' | 'unread'> {
  const out: Record<string, 'waiting' | 'unread'> = {}
  for (const st of Object.values(live)) {
    const p = pendingOf(st, seen[st.sessionId])
    if (p) out[st.sessionId] = p
  }
  return out
}

/**
 * Chats with a tab in the window, sent with the preview and the run. A tab stays after its Claude process exits, so
 * main's live terminals alone would miss it.
 */
export function openTabSessions(terminals: { sessionId: string | null }[]): string[] {
  return [...new Set(terminals.flatMap((t) => (t.sessionId ? [t.sessionId] : [])))]
}

/** Ids of the cleanup's notices; they tell about kept work, nobody is waiting. */
export const CLEANUP_NOTICE_PREFIX = 'cleanup-'

/** Chip a toast shows next to its title: "Aguardando você" for Claude waiting, none for a cleanup notice. */
export function noticeChip(item: Pick<AttentionItem, 'id'>): string | null {
  return item.id.startsWith(CLEANUP_NOTICE_PREFIX) ? null : 'Aguardando você'
}

/** One center item and toast per worktree kept with unsaved work; "Abrir chat" goes to its latest chat, or to it. */
export function cleanupNotices(skipped: CleanupSkip[], at: number): AttentionItem[] {
  return skipped
    .filter((s) => isUnsavedWork(s.reason))
    .map((s, i) => ({
      id: `${CLEANUP_NOTICE_PREFIX}${at}-${i}`,
      sessionId: s.latestChat?.sessionId ?? '',
      cwd: s.path,
      kind: 'attention' as const,
      ...skippedNotice(s.title, s.reason),
      at,
      read: false
    }))
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** Center item after the cleanup that runs when the app starts; null when it removed nothing. */
export function autoCleanupSummary(result: CleanupResult, days: number, at: number): AttentionItem | null {
  const parts = [
    ...(result.trashedChats > 0 ? [`${plural(result.trashedChats, 'conversa', 'conversas')} para a Lixeira`] : []),
    ...(result.removed.length > 0 ? [`${plural(result.removed.length, 'worktree removida', 'worktrees removidas')}`] : [])
  ]
  if (!parts.length) return null
  const kept = result.skipped.filter((s) => isUnsavedWork(s.reason)).length
  const keptText = kept > 0 ? ` ${plural(kept, 'worktree com trabalho não salvo ficou', 'worktrees com trabalho não salvo ficaram')}.` : ''
  return {
    id: `${CLEANUP_NOTICE_PREFIX}auto-${at}`,
    sessionId: '',
    cwd: '',
    kind: 'cleanup',
    title: 'Limpeza automática',
    body: `${parts.join(' e ')} (paradas há mais de ${plural(days, 'dia', 'dias')}).${keptText}`,
    at,
    read: false
  }
}
