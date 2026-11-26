// When a worktree whose branch already landed in the principal branch may be removed. Pure rule; git facts come from main.

/** A worktree must sit untouched this long before it is removed: a session may still commit docs after its merge. */
export const IDLE_MS = 60 * 60 * 1000

/** Worktrees created outside iaIDE change without it knowing, so the sweep also runs on a timer. */
export const SWEEP_EVERY_MS = 15 * 60 * 1000

/** Shortest timer `IAIDE_SWEEP_MS` may ask for: each tick sweeps every project. */
export const SWEEP_MIN_MS = 1000

/** `IAIDE_SWEEP_MS` (walks shorten the wait): missing, not a number or not positive gives 15 min; below 1 s gives 1 s. */
export function sweepEveryMs(raw: string | undefined): number {
  const ms = Number(raw?.trim() || NaN)
  if (!Number.isFinite(ms) || ms <= 0) return SWEEP_EVERY_MS
  return Math.max(ms, SWEEP_MIN_MS)
}

export interface CleanupFacts {
  isMain: boolean
  locked: boolean
  /** null = detached HEAD. */
  branch: string | null
  /** The repo's principal branch; null when it has none (see `defaultBranchFrom`). */
  principal: string | null
  /** A commit was made on the branch inside this worktree (`hasOwnCommit`): a fresh branch sits on main's commit and looks merged. */
  ownCommits: boolean
  /** The branch tip is an ancestor of the principal branch. */
  merged: boolean
  /** A commit in the branch reflog or the worktree HEAD reflog is not in the principal branch: work dropped by a reset, amend or rebase. */
  discarded: boolean
  /** Tracked or untracked (not ignored) changes. */
  dirty: boolean
  /** An iaIDE terminal is open inside it. */
  busy: boolean
  /** Latest of the tip commit time, the worktree HEAD reflog mtime and when the tip landed in the principal branch. */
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
  | 'discarded'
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
  if (f.discarded) return 'discarded'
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

export interface ReflogEntry {
  sha: string
  /** `%gs`: `commit: …`, `commit (amend): …`, `branch: Created from main`, `merge main: Fast-forward`, `reset: …`. */
  subject: string
}

/** Lines of `git reflog show --format=%H%x09%gs`. */
export function parseReflog(out: string): ReflogEntry[] {
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const tab = l.indexOf('\t')
      return tab < 0 ? { sha: l, subject: '' } : { sha: l.slice(0, tab), subject: l.slice(tab + 1) }
    })
}

/**
 * A commit was made on the branch inside this worktree: an entry of the worktree HEAD reflog whose subject starts
 * with `commit` and whose commit the branch reflog also holds. Creation, fast-forwards, resets and checking out an
 * old branch again are not.
 */
export function hasOwnCommit(head: ReflogEntry[], branch: ReflogEntry[]): boolean {
  const onBranch = new Set(branch.map((e) => e.sha))
  return head.some((e) => e.subject.startsWith('commit') && onBranch.has(e.sha))
}
