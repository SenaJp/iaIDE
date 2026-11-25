// When a worktree whose branch already landed in the principal branch may be removed. Pure rule; git facts come from main.

/** A worktree must sit untouched this long before it is removed: a session may still commit docs after its merge. */
export const IDLE_MS = 60 * 60 * 1000

/** Worktrees created outside iaIDE change without it knowing, so the sweep also runs on a timer. */
export const SWEEP_EVERY_MS = 15 * 60 * 1000

export interface CleanupFacts {
  isMain: boolean
  locked: boolean
  /** null = detached HEAD. */
  branch: string | null
  /** The repo's principal branch; null when it has none (see `defaultBranchFrom`). */
  principal: string | null
  /** The branch reflog has more than its creation entry: a fresh branch sits on main's commit and looks merged. */
  ownCommits: boolean
  /** The branch tip is an ancestor of the principal branch. */
  merged: boolean
  /** Tracked or untracked (not ignored) changes. */
  dirty: boolean
  /** An iaIDE terminal is open inside it. */
  busy: boolean
  /** Latest of the tip commit time and the worktree HEAD reflog mtime. */
  lastActivityMs: number
}

export type CleanupVerdict =
  | 'remove'
  | 'main'
  | 'locked'
  | 'detached'
  | 'no-principal'
  | 'principal'
  | 'busy'
  | 'dirty'
  | 'no-own-commit'
  | 'unmerged'
  | 'recent'

export function cleanupVerdict(f: CleanupFacts, now: number): CleanupVerdict {
  if (f.isMain) return 'main'
  if (f.locked) return 'locked'
  if (!f.branch) return 'detached'
  if (!f.principal) return 'no-principal'
  if (f.branch === f.principal) return 'principal'
  if (f.busy) return 'busy'
  if (f.dirty) return 'dirty'
  if (!f.ownCommits) return 'no-own-commit'
  if (!f.merged) return 'unmerged'
  if (now - f.lastActivityMs < IDLE_MS) return 'recent'
  return 'remove'
}

/** `origin/HEAD` target when set, else `main`, else `master`, else none. */
export function defaultBranchFrom(originHead: string | null, hasMain: boolean, hasMaster: boolean): string | null {
  const fromOrigin = originHead?.replace(/^refs\/remotes\/origin\//, '')
  if (fromOrigin) return fromOrigin
  if (hasMain) return 'main'
  if (hasMaster) return 'master'
  return null
}

export function cleanupMessage(branch: string, principal: string): string {
  return `Worktree ${branch} removida (já estava na ${principal})`
}
