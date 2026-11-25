import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { Project, Worktree, WorktreeStatus } from '@shared/types'
import { slugify } from '@shared/slug'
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
        pinnedAt: (r.pinned_at as number | null) ?? null
      })
    )
  }

  get(id: string): Project {
    const p = this.list().find((x) => x.id === id)
    if (!p) throw new Error(`Projeto não encontrado: ${id}`)
    return p
  }

  async add(dir: string): Promise<Project> {
    const top = (await git(dir, ['rev-parse', '--show-toplevel'])).trim()
    // If the user picked a linked worktree, register its main repo instead.
    const common = path.resolve(top, (await git(top, ['rev-parse', '--git-common-dir'])).trim())
    const repoPath = path.basename(common) === '.git' ? path.dirname(common) : top
    const existing = this.list().find((p) => p.repoPath === repoPath)
    if (existing) return existing
    const p: Project = { id: randomUUID(), name: path.basename(repoPath), repoPath, createdAt: Date.now(), color: null, pinnedAt: null }
    this.db.prepare('INSERT INTO projects(id, name, repo_path, created_at) VALUES(?,?,?,?)').run(p.id, p.name, p.repoPath, p.createdAt)
    return p
  }

  setColor(id: string, color: string | null): void {
    if (color !== null && !/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`Cor inválida: ${color}`)
    this.db.prepare('UPDATE projects SET color = ? WHERE id = ?').run(color, id)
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
    const wt = all.find((w) => w.path === dir || fs.realpathSync(w.path) === fs.realpathSync(dir))
    if (!wt) throw new Error('Worktree criada mas não encontrada na listagem')
    return wt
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

  /** The project's main branch: what `origin/HEAD` points at, else `main`, else `master`; null when it has none. */
  async mainBranch(projectId: string): Promise<string | null> {
    const repo = this.projects.get(projectId).repoPath
    const origin = await git(repo, ['symbolic-ref', '-q', 'refs/remotes/origin/HEAD']).then(
      (s) => s.trim().replace(/^refs\/remotes\/origin\//, ''),
      () => ''
    )
    if (origin) return origin
    for (const b of ['main', 'master']) if (await succeeds(repo, ['rev-parse', '--verify', '--quiet', `refs/heads/${b}`])) return b
    return null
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
    const main = await this.mainBranch(projectId)
    try {
      await git(p.repoPath, ['worktree', 'remove', wtPath])
    } catch (e) {
      if (fs.existsSync(wtPath)) throw e
      await git(p.repoPath, ['worktree', 'prune'])
      const left = parseWorktreePorcelain(await git(p.repoPath, ['worktree', 'list', '--porcelain']))
      if (left.some((w) => w.path === wtPath)) throw e
    }
    this.db.prepare('DELETE FROM worktree_meta WHERE path = ?').run(wtPath)
    const branchDeleted = branch !== main && (await succeeds(p.repoPath, ['branch', '-d', branch]))
    await this.list(projectId).catch(() => undefined)
    return { branchDeleted }
  }

  async status(wtPath: string): Promise<WorktreeStatus> {
    return parseStatusV2(await git(wtPath, ['status', '--porcelain=v2', '--branch']))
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
