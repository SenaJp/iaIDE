import type { Pending } from '@shared/attention'
import {
  chatsToTrash,
  clampCleanupDays,
  containsOtherWorktree,
  isOld,
  worktreeActivity,
  worktreeOf,
  worktreeVerdict,
  type ChatFacts,
  type CleanupPreview,
  type CleanupResult,
  type CleanupSkip
} from '@shared/cleanup'

export interface CleanupSession {
  sessionId: string
  cwd: string
  title: string
  lastAt: number
  pinned: boolean
}

export interface CleanupDeps {
  projects: () => { id: string; name: string; repoPath: string }[]
  worktrees: (projectId: string) => Promise<{ path: string; title: string; branch: string | null; isMain: boolean; locked: boolean }[]>
  /** Tracked or untracked (not ignored) changes; a folder already gone has none. */
  dirty: (wtPath: string) => Promise<boolean>
  isMerged: (projectId: string, branch: string) => Promise<boolean>
  /** Branches that are never removed (the principal and the detected default); empty when the project has none. */
  protectedBranches: (projectId: string) => Promise<string[]>
  lastGitActivity: (wtPath: string) => Promise<{ commitAt: number | null; reflogAt: number | null }>
  /** Throws when the worktree cannot be removed. */
  removeWithBranch: (projectId: string, wtPath: string, branch: string) => Promise<{ branchDeleted: boolean }>
  sessionsUnder: (roots: string[]) => CleanupSession[]
  /** Sessions bound to a live terminal; the renderer's `tabs` add the ones whose process exited. */
  openSessions: () => Set<string>
  /** An iaIDE terminal is open inside the worktree. */
  busy: (wtPath: string) => boolean
  /** Moves one chat to the Trash; throws when it fails. */
  trash: (sessionId: string) => Promise<void>
  now: () => number
}

type Chat = CleanupSession & ChatFacts & { worktreePath: string }

/** "Limpar conversas e worktrees antigas" over every project: what would go (`preview`) and the cleanup itself (`run`). */
export class CleanupService {
  constructor(private d: CleanupDeps) {}

  /** `tabs` = session ids of every chat tab the window still shows, exited or not; those chats stay. */
  async preview(days: number, pending: Record<string, Pending>, tabs: string[] = []): Promise<CleanupPreview> {
    return (await this.plan(days, pending, tabs)).preview
  }

  /**
   * Recomputes the preview, removes its worktrees (a failure keeps the worktree as "Alterações sem commit" and goes
   * on), then trashes the old chats outside every worktree that stayed. A failed trash goes on with the rest.
   */
  async run(days: number, pending: Record<string, Pending>, tabs: string[] = []): Promise<CleanupResult> {
    const plan = await this.plan(days, pending, tabs)
    const removed: CleanupResult['removed'] = []
    const skipped = [...plan.preview.skipped]
    for (const w of plan.preview.remove) {
      try {
        const { branchDeleted } = await this.d.removeWithBranch(w.projectId, w.path, w.branch)
        removed.push({ ...w, branchDeleted })
      } catch (e) {
        console.error('[cleanup] worktree remove failed', w.path, e)
        skipped.push({ ...w, reason: 'Alterações sem commit', latestChat: plan.latestChat(w.path) })
      }
    }
    const chats = chatsToTrash(plan.chats, { now: plan.now, days: plan.preview.days, keptPaths: skipped.map((s) => s.path), roots: plan.roots })
    const results = await Promise.allSettled(chats.map((c) => this.d.trash(c.sessionId)))
    results.forEach((r, i) => {
      if (r.status === 'rejected') console.error('[cleanup] trash failed', chats[i].sessionId, r.reason)
    })
    return { trashedChats: results.filter((r) => r.status === 'fulfilled').length, removed, skipped }
  }

  private async plan(rawDays: number, pending: Record<string, Pending>, tabs: string[]) {
    const days = clampCleanupDays(rawDays)
    const now = this.d.now()
    const trees: { project: { id: string; name: string; repoPath: string }; wt: Awaited<ReturnType<CleanupDeps['worktrees']>>[number] }[] = []
    const projects = this.d.projects()
    for (const project of projects) {
      const list = await this.d.worktrees(project.id).catch((e) => (console.error('[cleanup] worktree list failed', project.name, e), []))
      for (const wt of list) trees.push({ project, wt })
    }
    const roots = trees.map((t) => t.wt.path)
    // Every root git could delete with a folder: listed worktrees and each project's repo, even when its list failed.
    const known = [...roots, ...projects.map((p) => p.repoPath)]
    const open = new Set([...this.d.openSessions(), ...tabs])
    const chats: Chat[] = this.d.sessionsUnder(roots).map((s) => ({
      ...s,
      open: open.has(s.sessionId),
      pending: pending[s.sessionId] ?? null,
      worktreePath: worktreeOf(s.cwd, roots) ?? s.cwd
    }))
    const newest = new Map<string, Chat>()
    for (const c of chats) {
      const cur = newest.get(c.worktreePath)
      if (!cur || c.lastAt > cur.lastAt) newest.set(c.worktreePath, c)
    }
    const latestChat = (wtPath: string): CleanupSkip['latestChat'] => {
      const c = newest.get(wtPath)
      return c ? { sessionId: c.sessionId } : null
    }

    const mains = new Map<string, Promise<string[]>>()
    const mainOf = (projectId: string): Promise<string[]> => {
      // Unreadable: no main branch, and then `isMerged` cannot answer either, which keeps the worktree.
      if (!mains.has(projectId)) mains.set(projectId, this.d.protectedBranches(projectId).catch(() => []))
      return mains.get(projectId)!
    }

    const remove: CleanupPreview['remove'] = []
    const skipped: CleanupSkip[] = []
    for (const { project, wt } of trees) {
      if (wt.isMain) continue
      const git = await this.d.lastGitActivity(wt.path).catch(() => ({ commitAt: null, reflogAt: null }))
      if (!isOld(worktreeActivity({ ...git, lastChatAt: newest.get(wt.path)?.lastAt ?? null }), now, days)) continue
      // An unreadable status or merge check (null) counts as uncommitted work: the worktree stays.
      const dirty = await this.d.dirty(wt.path).catch(() => null)
      const merged = wt.branch ? await this.d.isMerged(project.id, wt.branch).catch(() => null) : false
      const verdict = worktreeVerdict({
        isMain: false,
        branch: wt.branch,
        locked: wt.locked,
        busy: this.d.busy(wt.path),
        dirty: dirty !== false || merged === null,
        merged: merged === true,
        isMainBranch: wt.branch !== null && (await mainOf(project.id)).includes(wt.branch),
        nested: containsOtherWorktree(wt.path, known)
      })
      const item = { projectId: project.id, projectName: project.name, path: wt.path, title: wt.title, branch: wt.branch }
      if (verdict === 'remove') remove.push({ ...item, branch: wt.branch! })
      else if (verdict !== 'never') skipped.push({ ...item, reason: verdict.skip, latestChat: latestChat(wt.path) })
    }
    const toTrash = chatsToTrash(chats, { now, days, keptPaths: skipped.map((s) => s.path), roots })
    return {
      preview: { days, chats: toTrash.map((c) => ({ sessionId: c.sessionId, title: c.title, worktreePath: c.worktreePath })), remove, skipped },
      chats,
      roots,
      now,
      latestChat
    }
  }
}
