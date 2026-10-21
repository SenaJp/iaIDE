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
      (r) => ({ id: r.id as string, name: r.name as string, repoPath: r.repo_path as string, createdAt: r.created_at as number })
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
    const p: Project = { id: randomUUID(), name: path.basename(repoPath), repoPath, createdAt: Date.now() }
    this.db.prepare('INSERT INTO projects(id, name, repo_path, created_at) VALUES(?,?,?,?)').run(p.id, p.name, p.repoPath, p.createdAt)
    return p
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
    private projects: ProjectService
  ) {}

  worktreesRoot(p: Project): string {
    return path.join(path.dirname(p.repoPath), '.iaide-worktrees', p.name)
  }

  async list(projectId: string): Promise<Worktree[]> {
    const p = this.projects.get(projectId)
    const items = parseWorktreePorcelain(await git(p.repoPath, ['worktree', 'list', '--porcelain']))
    const meta = new Map(
      (this.db.prepare('SELECT path, title, created_at FROM worktree_meta WHERE project_id = ?').all(projectId) as {
        path: string
        title: string
        created_at: number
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
          createdAt: m?.created_at ?? null
        }
      })
    this.known.set(projectId, list)
    return list
  }

  async create(projectId: string, title: string, baseRef?: string): Promise<Worktree> {
    const p = this.projects.get(projectId)
    const branch = slugify(title)
    const dir = path.join(this.worktreesRoot(p), branch.replace(/\//g, '-'))
    if (fs.existsSync(dir)) throw new Error(`Diretório já existe: ${dir}`)
    fs.mkdirSync(path.dirname(dir), { recursive: true })
    const branchExists = await git(p.repoPath, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])
      .then(() => true)
      .catch(() => false)
    const args = branchExists
      ? ['worktree', 'add', dir, branch]
      : ['worktree', 'add', '-b', branch, dir, ...(baseRef ? [baseRef] : [])]
    await git(p.repoPath, args)
    this.db
      .prepare('INSERT OR REPLACE INTO worktree_meta(path, project_id, title, created_at) VALUES(?,?,?,?)')
      .run(dir, projectId, title, Date.now())
    const all = await this.list(projectId)
    const wt = all.find((w) => w.path === dir || fs.realpathSync(w.path) === fs.realpathSync(dir))
    if (!wt) throw new Error('Worktree criada mas não encontrada na listagem')
    return wt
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
