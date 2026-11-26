import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { Project, Worktree, WorktreeStatus } from '@shared/types'
import { effectivePrincipal, type PrincipalInfo } from '@shared/principalBranch'
import { normalizeEmoji } from '@shared/projectBadge'
import { slugify } from '@shared/slug'
import { type CleanupFacts, cleanupVerdict, defaultBranchFrom, hasOwnCommit, parseReflog } from '@shared/worktreeCleanup'
import type { Db } from '../db'

export { slugify }

const run = promisify(execFile)

export async function git(cwd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run('git', ['-C', cwd, ...args], { maxBuffer: 32 * 1024 * 1024 })
    return stdout
  } catch (e) {
    const err = e as { stderr?: string; message: string }
    throw new Error((err.stderr || err.message).trim())
  }
}

const succeeds = (cwd: string, args: string[]): Promise<boolean> =>
  git(cwd, args).then(
    () => true,
    () => false
  )

/** Same folder on disk, whatever the spelling (symlink, letter case); paths that do not exist compare as text. */
function sameFolder(a: string, b: string): boolean {
  try {
    const x = fs.statSync(a)
    const y = fs.statSync(b)
    return x.dev === y.dev && x.ino === y.ino
  } catch {
    return path.resolve(a) === path.resolve(b)
  }
}

/** Why `git init` must not run in `dir`, or null when it may: a repository there would swallow every folder below it. */
export function initRefusal(dir: string, home: string): string | null {
  const d = path.resolve(dir)
  return sameFolder(d, home) || sameFolder(d, path.parse(d).root) ? `Não vou criar um repositório git em ${d}: escolha uma pasta de projeto.` : null
}

export interface MergedRemoval {
  projectId: string
  path: string
  branch: string
  principal: string
}

/** Latest of the tip commit time and the worktree's HEAD reflog mtime; `git status` (run all the time) touches neither. */
async function lastActivity(wtPath: string): Promise<number> {
  const commit = Number((await git(wtPath, ['log', '-1', '--format=%ct']).catch(() => '0')).trim()) * 1000
  const log = (await git(wtPath, ['rev-parse', '--git-path', 'logs/HEAD']).catch(() => '')).trim()
  let touched = 0
  try {
    if (log) touched = fs.statSync(path.resolve(wtPath, log)).mtimeMs
  } catch {
    /* no reflog yet */
  }
  return Math.max(commit || 0, touched)
}

/**
 * When the branch tip last landed in the principal branch: walking the principal's reflog from the newest entry,
 * the time of the oldest entry in the run that already contains the tip. A merge touches neither the tip commit nor
 * the worktree reflog, so without this the hour would count from the last commit. 0 when no entry contains it.
 */
async function landedAt(repo: string, branch: string, principal: string): Promise<number> {
  const out = await git(repo, ['reflog', 'show', '--date=unix', '--format=%H %gd', `refs/heads/${principal}`]).catch(() => '')
  let at = 0
  for (const line of out.split('\n')) {
    const [sha, selector] = line.split(' ')
    const t = Number(selector?.match(/@\{(\d+)\}$/)?.[1])
    if (!sha || !t) break
    const contains = await git(repo, ['merge-base', '--is-ancestor', `refs/heads/${branch}`, sha]).then(
      () => true,
      () => false
    )
    if (!contains) break
    at = t * 1000
  }
  return at
}

export interface PorcelainWorktree {
  path: string
  head: string
  branch: string | null
  bare: boolean
  locked: boolean
  prunable: boolean
}

export function parseWorktreePorcelain(out: string): PorcelainWorktree[] {
  const list: PorcelainWorktree[] = []
  for (const block of out.split(/\n\n+/)) {
    const lines = block.split('\n').filter(Boolean)
    if (!lines.length) continue
    const w: PorcelainWorktree = { path: '', head: '', branch: null, bare: false, locked: false, prunable: false }
    for (const l of lines) {
      const [k, ...rest] = l.split(' ')
      const v = rest.join(' ')
      if (k === 'worktree') w.path = v
      else if (k === 'HEAD') w.head = v
      else if (k === 'branch') w.branch = v.replace(/^refs\/heads\//, '')
      else if (k === 'bare') w.bare = true
      else if (k === 'locked') w.locked = true
      else if (k === 'prunable') w.prunable = true
    }
    if (w.path) list.push(w)
  }
  return list
}

export function parseStatusV2(out: string): WorktreeStatus {
  const s: WorktreeStatus = { dirty: 0, ahead: 0, behind: 0, upstream: null }
  for (const l of out.split('\n')) {
    if (!l) continue
    if (l.startsWith('# branch.ab ')) {
      const m = l.match(/\+(\d+) -(\d+)/)
      if (m) {
        s.ahead = Number(m[1])
        s.behind = Number(m[2])
      }
    } else if (l.startsWith('# branch.upstream ')) s.upstream = l.slice('# branch.upstream '.length)
    else if (!l.startsWith('#')) s.dirty++
  }
  return s
}

export class ProjectService {
  constructor(private db: Db) {}

  list(): Project[] {
    return (this.db.prepare('SELECT * FROM projects ORDER BY name COLLATE NOCASE').all() as Record<string, unknown>[]).map(
      (r) => ({
        id: r.id as string,
        name: r.name as string,
        repoPath: r.repo_path as string,
        createdAt: r.created_at as number,
        color: (r.color as string | null) ?? null,
        pinnedAt: (r.pinned_at as number | null) ?? null,
        emoji: (r.emoji as string | null) ?? null,
        principalBranch: (r.principal_branch as string | null) ?? null
      })
    )
  }

  get(id: string): Project {
    const p = this.list().find((x) => x.id === id)
    if (!p) throw new Error(`Projeto não encontrado: ${id}`)
    return p
  }

  async add(dir: string, home = os.homedir()): Promise<Project> {
    const top = (
      await git(dir, ['rev-parse', '--show-toplevel']).catch(async (e: Error) => {
        // A plain folder becomes a repository right away; the home folder or `/` never does.
        if (!/not a git repository/.test(e.message)) throw e
        const refusal = initRefusal(dir, home)
        if (refusal) throw new Error(refusal)
        // Run from the parent: `git init <dir>` would create a missing folder, so only a real "not a repository" gets here.
        await git(path.dirname(path.resolve(dir)), ['init', path.resolve(dir)])
        return dir
      })
    ).trim()
    // If the user picked a linked worktree, register its main repo instead.
    const common = path.resolve(top, (await git(top, ['rev-parse', '--git-common-dir'])).trim())
    const repoPath = path.basename(common) === '.git' ? path.dirname(common) : top
    const existing = this.list().find((p) => p.repoPath === repoPath)
    if (existing) return existing
    const p: Project = { id: randomUUID(), name: path.basename(repoPath), repoPath, createdAt: Date.now(), color: null, pinnedAt: null, emoji: null, principalBranch: null }
    this.db.prepare('INSERT INTO projects(id, name, repo_path, created_at) VALUES(?,?,?,?)').run(p.id, p.name, p.repoPath, p.createdAt)
    return p
  }

  setColor(id: string, color: string | null): void {
    if (color !== null && !/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`Cor inválida: ${color}`)
    this.db.prepare('UPDATE projects SET color = ? WHERE id = ?').run(color, id)
  }

  /** Stores the first emoji grapheme of `emoji`; null clears it. */
  setEmoji(id: string, emoji: string | null): void {
    const value = emoji === null ? null : normalizeEmoji(emoji)
    if (emoji !== null && !value) throw new Error('Emoji inválido')
    this.db.prepare('UPDATE projects SET emoji = ? WHERE id = ?').run(value, id)
  }

  /** Stores `branch` as the principal after checking it is a local branch; null goes back to automatic. */
  async setPrincipal(id: string, branch: string | null): Promise<void> {
    if (branch !== null) {
      const local =
        !!branch &&
        !branch.startsWith('-') &&
        (await git(this.get(id).repoPath, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
          .then(() => true)
          .catch(() => false))
      if (!local) throw new Error(`Branch local não encontrada: ${branch}`)
    }
    this.db.prepare('UPDATE projects SET principal_branch = ? WHERE id = ?').run(branch, id)
  }

  setPinned(id: string, pinned: boolean): void {
    this.db.prepare('UPDATE projects SET pinned_at = ? WHERE id = ?').run(pinned ? Date.now() : null, id)
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(id)
    this.db.prepare('DELETE FROM worktree_meta WHERE project_id = ?').run(id)
  }
}

export class WorktreeService {
  /** Cache of last known worktree paths per project (for synchronous cwd -> project mapping). */
  private known = new Map<string, Worktree[]>()

  constructor(
    private db: Db,
    private projects: ProjectService,
    /** Where isolated worktrees live: inside the app's own data dir, never next to the user's repos. */
    private worktreesDir: string
  ) {}

  worktreesRoot(p: Project): string {
    return path.join(this.worktreesDir, p.name)
  }

  async list(projectId: string): Promise<Worktree[]> {
    const p = this.projects.get(projectId)
    const items = parseWorktreePorcelain(await git(p.repoPath, ['worktree', 'list', '--porcelain']))
    const meta = new Map(
      (this.db.prepare('SELECT path, title, created_at, ephemeral FROM worktree_meta WHERE project_id = ?').all(projectId) as {
        path: string
        title: string
        created_at: number
        ephemeral: number
      }[]).map((m) => [m.path, m])
    )
    const list = items
      .filter((w) => !w.bare)
      .map((w, i): Worktree => {
        const m = meta.get(w.path)
        return {
          path: w.path,
          projectId,
          branch: w.branch,
          head: w.head.slice(0, 8),
          title: m?.title ?? (i === 0 ? (w.branch ?? 'main') : (w.branch ?? path.basename(w.path))),
          isMain: i === 0,
          locked: w.locked,
          createdAt: m?.created_at ?? null,
          ephemeral: i > 0 && m?.ephemeral === 1
        }
      })
    this.known.set(projectId, list)
    return list
  }

  /**
   * New demand. `isolated` creates an ephemeral worktree folder (cleaned up by `sweep` once done);
   * otherwise the branch is checked out in the main repo, so no folder is created at all.
   */
  async create(projectId: string, title: string, baseRef: string | undefined, isolated: boolean): Promise<Worktree> {
    const p = this.projects.get(projectId)
    const branch = slugify(title)
    if (baseRef?.startsWith('-')) throw new Error(`Ref inválida: ${baseRef}`)
    const branchExists = await git(p.repoPath, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])
      .then(() => true)
      .catch(() => false)
    if (!isolated) {
      const s = await this.status(p.repoPath)
      if (s.dirty > 0) throw new Error(`O repositório principal tem ${s.dirty} arquivo(s) alterados sem commit. Faça commit/stash antes ou use uma worktree isolada.`)
      await git(p.repoPath, branchExists ? ['checkout', branch] : ['checkout', '-b', branch, ...(baseRef ? [baseRef] : [])])
      return (await this.list(projectId))[0]
    }
    const dir = path.join(this.worktreesRoot(p), branch.replace(/\//g, '-'))
    if (fs.existsSync(dir)) throw new Error(`Diretório já existe: ${dir}`)
    fs.mkdirSync(path.dirname(dir), { recursive: true })
    const args = branchExists
      ? ['worktree', 'add', dir, branch]
      : ['worktree', 'add', '-b', branch, dir, ...(baseRef ? [baseRef] : [])]
    await git(p.repoPath, args)
    this.db
      .prepare('INSERT OR REPLACE INTO worktree_meta(path, project_id, title, created_at, ephemeral) VALUES(?,?,?,?,1)')
      .run(dir, projectId, title, Date.now())
    const all = await this.list(projectId)
    const wt = all.find((w) => sameFolder(w.path, dir))
    if (!wt) throw new Error('Worktree criada mas não encontrada na listagem')
    return wt
  }

  /**
   * Folder for a chat on the project's principal branch (see `principal`): the worktree already on it,
   * else a new ephemeral worktree of that branch. Never checks out a branch in an existing worktree.
   */
  async mainBranchPath(projectId: string): Promise<string> {
    const p = this.projects.get(projectId)
    const { branch } = await this.principal(projectId)
    if (!branch) throw new Error(`${p.name} não tem branch main/master`)
    // A worktree whose folder was deleted outside git still holds the branch; prune drops only those records.
    await git(p.repoPath, ['worktree', 'prune'])
    const on =(await this.list(projectId)).find((w) => w.branch === branch)
    if (on) return on.path
    const dir = path.join(this.worktreesRoot(p), branch.replace(/\//g, '-'))
    if (fs.existsSync(dir)) throw new Error(`Diretório já existe: ${dir}`)
    fs.mkdirSync(path.dirname(dir), { recursive: true })
    // A branch only on the remote becomes a local one tracking it (git's own guess for `worktree add`).
    await git(p.repoPath, ['worktree', 'add', dir, branch])
    this.db
      .prepare('INSERT OR REPLACE INTO worktree_meta(path, project_id, title, created_at, ephemeral) VALUES(?,?,?,?,1)')
      .run(dir, projectId, branch, Date.now())
    const wt = (await this.list(projectId)).find((w) => sameFolder(w.path, dir))
    if (!wt) throw new Error('Worktree criada mas não encontrada na listagem')
    return wt.path
  }

  /**
   * Remove ephemeral worktrees that are finished: no uncommitted changes and no terminal open in them.
   * Commits stay safe on the branch. `only` limits the check to the worktree containing that path.
   * Returns the removed paths per project.
   */
  async sweep(busy: (wtPath: string) => boolean, only?: string): Promise<Map<string, string[]>> {
    const removed = new Map<string, string[]>()
    for (const p of this.projects.list()) {
      const list = await this.list(p.id).catch(() => [] as Worktree[])
      const done = list.filter((x) => x.ephemeral && !busy(x.path) && (!only || only === x.path || only.startsWith(x.path + '/')))
      for (const w of done) {
        const s = await this.status(w.path).catch(() => null)
        if (!s || s.dirty > 0) continue
        // Without --force git refuses anyway if something changed in the meantime.
        const ok = await git(p.repoPath, ['worktree', 'remove', w.path])
          .then(() => true)
          .catch((e) => {
            console.error('[worktrees] limpeza falhou', w.path, e)
            return false
          })
        if (!ok) continue
        this.db.prepare('DELETE FROM worktree_meta WHERE path = ?').run(w.path)
        removed.set(p.id, [...(removed.get(p.id) ?? []), w.path])
      }
      if (removed.has(p.id)) await this.list(p.id).catch(() => undefined)
    }
    return removed
  }

  /**
   * Remove worktrees whose branch already landed in the repo's principal branch (see `cleanupVerdict`), then
   * delete that branch with `branch -d`. Never forced: git refuses anything with work that would be lost.
   * Folders already gone from disk are only pruned from git's records; their branches stay.
   */
  async sweepMerged(busy: (wtPath: string) => boolean, now: number): Promise<MergedRemoval[]> {
    const removed: MergedRemoval[] = []
    for (const p of this.projects.list()) {
      const repo = p.repoPath
      const ok = (args: string[]): Promise<boolean> =>
        git(repo, args)
          .then(() => true)
          .catch(() => false)
      const items = await git(repo, ['worktree', 'list', '--porcelain'])
        .then(parseWorktreePorcelain)
        .catch(() => [] as PorcelainWorktree[])
      if (items.some((w) => w.prunable)) await ok(['worktree', 'prune'])
      // A principal that is not a local branch counts as none: nothing to compare against, so nothing goes.
      const info = await this.principal(p.id)
      const principal = info.exists ? info.branch : null
      let changed = false
      for (const [i, w] of items.entries()) {
        if (w.bare || w.prunable) continue
        const quick = { isMain: i === 0, locked: w.locked, branch: w.branch, principal, busy: busy(w.path) }
        // Structural reasons first, so no git call runs for worktrees that stay anyway.
        if (cleanupVerdict({ ...quick, ownCommits: true, merged: true, discarded: false, dirty: false, lastActivityMs: 0 }, now) !== 'remove') continue
        const branch = w.branch!
        const reflog = (cwd: string, ref: string): Promise<ReturnType<typeof parseReflog>> =>
          git(cwd, ['reflog', 'show', '--format=%H%x09%gs', ref]).then(parseReflog, () => [])
        const branchLog = await reflog(repo, `refs/heads/${branch}`)
        const headLog = await reflog(w.path, 'HEAD')
        const logged = [...new Set([...branchLog, ...headLog].map((e) => e.sha))]
        const facts: CleanupFacts = {
          ...quick,
          // Untracked files forced on: `status.showUntrackedFiles=no` would hide them, and `worktree remove` follows the same config.
          dirty: await git(w.path, ['status', '--porcelain=v2', '--untracked-files=normal']).then(
            (out) => parseStatusV2(out).dirty > 0,
            () => true
          ),
          ownCommits: hasOwnCommit(headLog, branchLog),
          merged: await ok(['merge-base', '--is-ancestor', `refs/heads/${branch}`, `refs/heads/${principal}`]),
          // Any logged commit outside the principal branch; an error (a missing object) counts as outside.
          discarded: await git(repo, ['rev-list', '--max-count=1', ...logged, '--not', `refs/heads/${principal}`]).then(
            (out) => out.trim() !== '',
            () => true
          ),
          lastActivityMs: 0
        }
        if (cleanupVerdict(facts, now) !== 'remove') continue
        // Only a worktree that would go otherwise pays for the reflog walk.
        facts.lastActivityMs = Math.max(await lastActivity(w.path), await landedAt(repo, branch, principal!))
        if (cleanupVerdict(facts, now) !== 'remove') continue
        if (!(await ok(['worktree', 'remove', w.path]))) continue
        changed = true
        this.db.prepare('DELETE FROM worktree_meta WHERE path = ?').run(w.path)
        await ok(['branch', '-d', branch])
        removed.push({ projectId: p.id, path: w.path, branch, principal: principal! })
      }
      if (changed) await this.list(p.id).catch(() => undefined)
    }
    return removed
  }

  async remove(wtPath: string, force: boolean): Promise<void> {
    const row = this.db.prepare('SELECT project_id FROM worktree_meta WHERE path = ?').get(wtPath) as
      | { project_id: string }
      | undefined
    const projectId = row?.project_id ?? this.projectIdForPath(wtPath)
    if (!projectId) throw new Error('Worktree não pertence a nenhum projeto')
    const p = this.projects.get(projectId)
    if (path.resolve(wtPath) === path.resolve(p.repoPath)) throw new Error('Não é possível remover a worktree principal')
    await git(p.repoPath, ['worktree', 'remove', ...(force ? ['--force'] : []), wtPath])
    this.db.prepare('DELETE FROM worktree_meta WHERE path = ?').run(wtPath)
    await this.list(projectId)
  }

  /** Branch the cleanup measures against: the project's principal (chosen, else `origin/HEAD`, `main`, `master`); null when none. */
  async mainBranch(projectId: string): Promise<string | null> {
    return (await this.principal(projectId)).branch
  }

  /** Branches no cleanup removes: the principal and, when the user chose another one, the detected default too. */
  async protectedBranches(projectId: string): Promise<string[]> {
    const { branch, detected } = await this.principal(projectId)
    return [...new Set([branch, detected].filter((b): b is string => b !== null))]
  }

  /** The branch tip is in the main branch (local, or its `origin` copy); false when the project has no main branch. */
  async isMerged(projectId: string, branch: string): Promise<boolean> {
    const main = await this.mainBranch(projectId)
    if (!main) return false
    const repo = this.projects.get(projectId).repoPath
    for (const target of [`refs/heads/${main}`, `refs/remotes/origin/${main}`]) {
      if (await succeeds(repo, ['merge-base', '--is-ancestor', `refs/heads/${branch}`, target])) return true
    }
    return false
  }

  /** Tip commit time and the worktree's HEAD reflog mtime (ms); `git status`, run all the time, touches neither. Null when unknown. */
  async lastGitActivity(wtPath: string): Promise<{ commitAt: number | null; reflogAt: number | null }> {
    const ct = Number((await git(wtPath, ['log', '-1', '--format=%ct']).catch(() => '')).trim())
    const log = (await git(wtPath, ['rev-parse', '--git-path', 'logs/HEAD']).catch(() => '')).trim()
    let reflogAt: number | null = null
    try {
      if (log) reflogAt = fs.statSync(path.resolve(wtPath, log)).mtimeMs
    } catch {
      /* no reflog yet */
    }
    return { commitAt: ct > 0 ? ct * 1000 : null, reflogAt }
  }

  /** Tracked or untracked (not ignored) changes; a folder already gone has none. */
  async hasChanges(wtPath: string): Promise<boolean> {
    if (!fs.existsSync(wtPath)) return false
    // Untracked forced on: `status.showUntrackedFiles=no` would hide them.
    return parseStatusV2(await git(wtPath, ['status', '--porcelain=v2', '--untracked-files=normal'])).dirty > 0
  }

  /**
   * `git worktree remove` without `--force` (throws when git refuses), then `git branch -d`. A branch git refuses to
   * delete stays: `branchDeleted` is false. The project's main branch always stays. A folder already gone is dropped
   * from git's records.
   */
  async removeWithBranch(projectId: string, wtPath: string, branch: string): Promise<{ branchDeleted: boolean }> {
    const p = this.projects.get(projectId)
    if (path.resolve(wtPath) === path.resolve(p.repoPath)) throw new Error('Não é possível remover a worktree principal')
    // Read before the removal: once `branch -d main` ran, the main branch could not be found any more.
    const keep = await this.protectedBranches(projectId)
    try {
      await git(p.repoPath, ['worktree', 'remove', wtPath])
    } catch (e) {
      if (fs.existsSync(wtPath)) throw e
      await git(p.repoPath, ['worktree', 'prune'])
      const left = parseWorktreePorcelain(await git(p.repoPath, ['worktree', 'list', '--porcelain']))
      if (left.some((w) => w.path === wtPath)) throw e
    }
    this.db.prepare('DELETE FROM worktree_meta WHERE path = ?').run(wtPath)
    const branchDeleted = !keep.includes(branch) && (await succeeds(p.repoPath, ['branch', '-d', branch]))
    await this.list(projectId).catch(() => undefined)
    return { branchDeleted }
  }

  async status(wtPath: string): Promise<WorktreeStatus> {
    return parseStatusV2(await git(wtPath, ['status', '--porcelain=v2', '--branch']))
  }

  /** The project's principal branch: the user's choice, else `origin/HEAD` → `main` → `master`. */
  async principal(projectId: string): Promise<PrincipalInfo> {
    const p = this.projects.get(projectId)
    const ok = (args: string[]): Promise<boolean> =>
      git(p.repoPath, args)
        .then(() => true)
        .catch(() => false)
    // `show-ref` matches the exact ref: `rev-parse` would also accept `master~0` or `main@{0}`.
    const local = (b: string): Promise<boolean> => ok(['show-ref', '--verify', '--quiet', `refs/heads/${b}`])
    const originHead = await git(p.repoPath, ['symbolic-ref', '-q', 'refs/remotes/origin/HEAD'])
      .then((s) => s.trim() || null)
      .catch(() => null)
    const detected = defaultBranchFrom(originHead, await local('main'), await local('master'))
    const branch = effectivePrincipal(p.principalBranch, detected)
    return { branch, chosen: p.principalBranch, detected, exists: branch !== null && (await local(branch)) }
  }

  /** Checks out the principal branch in the root folder; refuses when the root has uncommitted changes. */
  async checkoutPrincipal(projectId: string): Promise<Worktree[]> {
    const info = await this.principal(projectId)
    if (!info.branch || !info.exists) throw new Error(`Branch local não encontrada: ${info.branch ?? ''}`)
    const root = (await this.list(projectId)).find((w) => w.isMain)!.path
    const s = await this.status(root)
    if (s.dirty > 0) throw new Error(`A pasta raiz tem ${s.dirty} arquivo(s) alterados sem commit. Faça commit/stash antes.`)
    await git(root, ['checkout', info.branch])
    return this.list(projectId)
  }

  /** Local branch names, most recent commit first. */
  async branches(projectId: string): Promise<string[]> {
    const p = this.projects.get(projectId)
    const out = await git(p.repoPath, ['for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads'])
    return out.split('\n').filter(Boolean)
  }

  async refs(projectId: string): Promise<string[]> {
    const p = this.projects.get(projectId)
    const out = await git(p.repoPath, ['for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads', 'refs/remotes'])
    return out.split('\n').filter((r) => r && !r.endsWith('/HEAD'))
  }

  /** Paths of every worktree of a project (from cache; call list() first). */
  roots(projectId: string): string[] {
    return (this.known.get(projectId) ?? []).map((w) => w.path)
  }

  async refreshAll(): Promise<void> {
    for (const p of this.projects.list()) await this.list(p.id).catch(() => undefined)
  }

  projectIdForPath(p: string): string | null {
    return this.locate(p)?.projectId ?? null
  }

  /** Find the (deepest) known worktree containing `cwd`. */
  locate(cwd: string): Worktree | null {
    let best: Worktree | null = null
    for (const list of this.known.values()) {
      for (const w of list) {
        if ((cwd === w.path || cwd.startsWith(w.path + '/')) && (!best || w.path.length > best.path.length)) best = w
      }
    }
    return best
  }
}
