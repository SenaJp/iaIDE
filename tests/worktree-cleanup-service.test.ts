import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { ProjectService, WorktreeService } from '../src/main/services/git'
import { IDLE_MS } from '../src/shared/worktreeCleanup'

let tmp: string
let repo: string
let db: Db
let wts: WorktreeService
let projectId: string

const sh = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' })
const hasBranch = (b: string): boolean => sh(repo, 'branch', '--list', b).trim() !== ''
const later = (): number => Date.now() + 2 * IDLE_MS
const idle = (): boolean => false

/** A linked worktree on `branch` with `commits` own commits, optionally merged into main. */
function linked(branch: string, commits: number, merge: boolean): string {
  const dir = path.join(tmp, branch.replace(/\//g, '-'))
  sh(repo, 'worktree', 'add', '-q', '-b', branch, dir, 'main')
  for (let i = 0; i < commits; i++) sh(dir, 'commit', '-q', '--allow-empty', '-m', `${branch} ${i}`)
  if (merge) sh(repo, 'merge', '-q', '--ff-only', branch)
  return dir
}

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-clean-')))
  repo = path.join(tmp, 'demo')
  fs.mkdirSync(repo)
  sh(repo, 'init', '-q', '-b', 'main')
  sh(repo, 'commit', '-q', '--allow-empty', '-m', 'init')
  db = openDb(':memory:')
  const projects = new ProjectService(db)
  wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
  projectId = (await projects.add(repo)).id
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('sweepMerged', () => {
  it('removes folder and branch', async () => {
    const dir = linked('feat/done', 1, true)
    const removed = await wts.sweepMerged(idle, later())
    expect(removed).toEqual([{ projectId, path: dir, branch: 'feat/done', principal: 'main' }])
    expect(fs.existsSync(dir)).toBe(false)
    expect(hasBranch('feat/done')).toBe(false)
    expect((await wts.list(projectId)).map((w) => w.path)).toEqual([repo])
  })

  it('keeps an unmerged branch', async () => {
    const dir = linked('feat/open', 1, false)
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
    expect(hasBranch('feat/open')).toBe(true)
  })

  it('keeps an unmerged tip the reflogs no longer hold', async () => {
    // The merged check alone decides: the reflogs keep only the first, merged commit; the newer tip is not in main.
    const dir = linked('feat/tip', 1, true)
    sh(dir, 'commit', '-q', '--allow-empty', '-m', 'after the merge')
    sh(repo, 'reflog', 'delete', 'refs/heads/feat/tip@{0}')
    sh(dir, 'reflog', 'delete', 'HEAD@{0}')
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
    expect(hasBranch('feat/tip')).toBe(true)
  })

  it('keeps a branch with no own commit', async () => {
    // Fresh branch on main's commit: an ancestor of main, but nothing was ever committed on it.
    const dir = linked('feat/fresh', 0, false)
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
  })

  it('keeps dirty, busy and recently active worktrees', async () => {
    const dirty = linked('feat/dirty', 1, true)
    fs.writeFileSync(path.join(dirty, 'new.txt'), 'x')
    const busy = linked('feat/busy', 1, true)
    const recent = linked('feat/recent', 1, true)
    const removed = await wts.sweepMerged((p) => p === busy, later())
    expect(removed).toEqual([{ projectId, path: recent, branch: 'feat/recent', principal: 'main' }])
    expect(await wts.sweepMerged(idle, Date.now())).toEqual([])
    expect(fs.existsSync(dirty) && fs.existsSync(busy)).toBe(true)
  })

  it('keeps a branch git refuses to delete', async () => {
    const dir = linked('feat/kept', 1, true)
    const next = linked('feat/next', 1, true)
    // The main checkout moves to a branch without those commits, so `branch -d` (checked against HEAD) refuses.
    sh(repo, 'checkout', '-q', '-b', 'old', 'main~2')
    const removed = await wts.sweepMerged(idle, later())
    expect(removed.map((r) => r.branch)).toEqual(['feat/kept', 'feat/next'])
    expect(fs.existsSync(dir) || fs.existsSync(next)).toBe(false)
    expect(hasBranch('feat/kept') && hasBranch('feat/next')).toBe(true)
  })

  it('failed remove keeps the branch', async () => {
    const parent = path.join(tmp, 'locked-parent')
    fs.mkdirSync(parent)
    const dir = path.join(parent, 'wt')
    sh(repo, 'worktree', 'add', '-q', '-b', 'feat/stuck', dir, 'main')
    sh(dir, 'commit', '-q', '--allow-empty', '-m', 'stuck')
    sh(repo, 'merge', '-q', '--ff-only', 'feat/stuck')
    const ok = linked('feat/ok', 1, true)
    fs.chmodSync(parent, 0o555)
    try {
      const removed = await wts.sweepMerged(idle, later())
      expect(removed.map((r) => r.path)).toEqual([ok])
      expect(fs.existsSync(dir)).toBe(true)
      expect(hasBranch('feat/stuck')).toBe(true)
    } finally {
      fs.chmodSync(parent, 0o755)
    }
  })

  it('prunes a missing folder', async () => {
    const dir = linked('feat/gone', 1, true)
    fs.rmSync(dir, { recursive: true, force: true })
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(sh(repo, 'worktree', 'list', '--porcelain')).not.toContain(dir)
    expect(hasBranch('feat/gone')).toBe(true)
  })

  it('keeps an untracked file hidden by showUntrackedFiles=no', async () => {
    const dir = linked('feat/hidden', 1, true)
    sh(repo, 'config', 'status.showUntrackedFiles', 'no')
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'draft')
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.readFileSync(path.join(dir, 'notes.txt'), 'utf8')).toBe('draft')
    expect(hasBranch('feat/hidden')).toBe(true)
  })

  it('reset to main after own commits keeps it', async () => {
    // Two commits thrown away with reset --hard: the tip sits on main, but only the reflogs still hold that work.
    const dir = linked('feat/redo', 2, false)
    sh(dir, 'reset', '-q', '--hard', 'main')
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
    expect(hasBranch('feat/redo')).toBe(true)
  })

  it('a fast-forward of main is not an own commit', async () => {
    const dir = path.join(tmp, 'pull')
    sh(repo, 'worktree', 'add', '-q', '-b', 'feat/pull', dir, 'main')
    sh(repo, 'commit', '-q', '--allow-empty', '-m', 'main moves on')
    sh(dir, 'merge', '-q', '--ff-only', 'main')
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
    expect(hasBranch('feat/pull')).toBe(true)
  })

  it('a merged branch checked out again in a new worktree is kept', async () => {
    // Its old commits were made in a worktree that is gone; nothing was committed in this one.
    const first = linked('feat/old', 1, true)
    sh(repo, 'worktree', 'remove', first)
    const dir = path.join(tmp, 'again')
    sh(repo, 'worktree', 'add', '-q', dir, 'feat/old')
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
    expect(hasBranch('feat/old')).toBe(true)
  })

  it('idle time counts from the merge into main', async () => {
    // Last commit and checkout 2 h old; the merge into main happens now (T).
    const T = Date.now()
    const old = new Date(T - 2 * IDLE_MS)
    const dir = path.join(tmp, 'late')
    sh(repo, 'worktree', 'add', '-q', '-b', 'feat/late', dir, 'main')
    const date = `${Math.floor(old.getTime() / 1000)} +0000`
    execFileSync('git', ['-C', dir, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'late'], {
      env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
    })
    fs.utimesSync(path.resolve(dir, sh(dir, 'rev-parse', '--git-path', 'logs/HEAD').trim()), old, old)
    sh(repo, 'merge', '-q', '--ff-only', 'feat/late')
    // Merged 1 min ago: kept.
    expect(await wts.sweepMerged(idle, T + 60_000)).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
    // Merged 2 h ago: removed.
    expect((await wts.sweepMerged(idle, T + 2 * IDLE_MS)).map((r) => r.branch)).toEqual(['feat/late'])
    expect(fs.existsSync(dir)).toBe(false)
  })

  it('removes nothing in a repo without a principal branch', async () => {
    sh(repo, 'branch', '-m', 'main', 'trunk')
    const dir = path.join(tmp, 'x')
    sh(repo, 'worktree', 'add', '-q', '-b', 'feat/x', dir, 'trunk')
    sh(dir, 'commit', '-q', '--allow-empty', '-m', 'x')
    sh(repo, 'merge', '-q', '--ff-only', 'feat/x')
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
  })
})
