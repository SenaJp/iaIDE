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
let dbFile: string
let db: Db
let projects: ProjectService
let wts: WorktreeService
let id: string

const sh = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' })

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-principal-')))
  repo = path.join(tmp, 'demo')
  fs.mkdirSync(repo)
  sh(repo, 'init', '-q', '-b', 'main')
  sh(repo, 'commit', '-q', '--allow-empty', '-m', 'init')
  sh(repo, 'branch', 'master')
  dbFile = path.join(tmp, 'index.db')
  db = openDb(dbFile)
  projects = new ProjectService(db)
  wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
  id = (await projects.add(repo)).id
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

const chosen = (p: ProjectService = projects): string | null => p.get(id).principalBranch

describe('principal choice', () => {
  it('a new project has no choice', () => {
    expect(chosen()).toBeNull()
  })

  it('saves a local branch', async () => {
    await projects.setPrincipal(id, 'master')
    expect(chosen()).toBe('master')
  })

  it('clears the choice', async () => {
    await projects.setPrincipal(id, 'master')
    await projects.setPrincipal(id, null)
    expect(chosen()).toBeNull()
  })

  it('refuses a non-local branch', async () => {
    await projects.setPrincipal(id, 'master')
    // A remote-tracking ref only: `origin/staging` exists, `refs/heads/staging` does not.
    sh(repo, 'update-ref', 'refs/remotes/origin/staging', 'HEAD')
    for (const name of ['nope', 'staging', 'origin/staging', '-x', '', 'master~0', 'main@{0}', 'main^{commit}']) {
      await expect(projects.setPrincipal(id, name)).rejects.toThrow(`Branch local não encontrada: ${name}`)
    }
    expect(chosen()).toBe('master')
  })

  it('survives a reopened database', async () => {
    await projects.setPrincipal(id, 'master')
    db.close()
    db = openDb(dbFile)
    expect(chosen(new ProjectService(db))).toBe('master')
  })
})

const later = (): number => Date.now() + 2 * IDLE_MS
const idle = (): boolean => false

/** A linked worktree on a new `branch` from `base` with one own commit. */
function linked(branch: string, base: string): string {
  const dir = path.join(tmp, branch.replace(/\//g, '-'))
  sh(repo, 'worktree', 'add', '-q', '-b', branch, dir, base)
  sh(dir, 'commit', '-q', '--allow-empty', '-m', branch)
  return dir
}

/** Points `origin/HEAD` at `origin/<branch>`, as a clone would. */
function originHead(branch: string): void {
  sh(repo, 'update-ref', `refs/remotes/origin/${branch}`, 'HEAD')
  sh(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${branch}`)
}

describe('effective principal of a project', () => {
  it('detects the principal: choice, then origin/HEAD, then main, then master', async () => {
    originHead('staging')
    expect(await wts.principal(id)).toEqual({ branch: 'staging', chosen: null, detected: 'staging', exists: false })
    sh(repo, 'branch', 'staging')
    expect(await wts.principal(id)).toEqual({ branch: 'staging', chosen: null, detected: 'staging', exists: true })
    await projects.setPrincipal(id, 'master')
    expect(await wts.principal(id)).toEqual({ branch: 'master', chosen: 'master', detected: 'staging', exists: true })
    await projects.setPrincipal(id, null)
    sh(repo, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD')
    expect(await wts.principal(id)).toEqual({ branch: 'main', chosen: null, detected: 'main', exists: true })
    sh(repo, 'checkout', '-q', 'master')
    sh(repo, 'branch', '-D', 'main')
    expect(await wts.principal(id)).toEqual({ branch: 'master', chosen: null, detected: 'master', exists: true })
    sh(repo, 'checkout', '-q', '--detach')
    sh(repo, 'branch', '-D', 'master')
    expect(await wts.principal(id)).toEqual({ branch: null, chosen: null, detected: null, exists: false })
  })

  it('a chosen branch deleted later no longer exists', async () => {
    await projects.setPrincipal(id, 'master')
    sh(repo, 'branch', '-D', 'master')
    expect(await wts.principal(id)).toEqual({ branch: 'master', chosen: 'master', detected: 'main', exists: false })
  })

  it('lists local branches only', async () => {
    originHead('staging')
    expect((await wts.branches(id)).sort()).toEqual(['main', 'master'])
  })
})

describe('cleanup against the principal', () => {
  it('sweep uses the chosen principal', async () => {
    originHead('staging')
    sh(repo, 'branch', 'staging')
    const dir = linked('feat/y', 'master')
    sh(repo, 'branch', '-f', 'master', 'feat/y')
    // Detected principal `staging` does not contain feat/y: it stays.
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    await projects.setPrincipal(id, 'master')
    expect(await wts.sweepMerged(idle, later())).toEqual([{ projectId: id, path: dir, branch: 'feat/y', principal: 'master' }])
    expect(fs.existsSync(dir)).toBe(false)
  })

  it('sweep skips a missing principal', async () => {
    await projects.setPrincipal(id, 'master')
    sh(repo, 'branch', '-D', 'master')
    const dir = linked('feat/z', 'main')
    sh(repo, 'merge', '-q', '--ff-only', 'feat/z')
    // Merged into `main`, which detection would pick, but the chosen `master` is gone.
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
  })

  it('sweep keeps the principal worktree', async () => {
    await projects.setPrincipal(id, 'master')
    const dir = path.join(tmp, 'master-wt')
    sh(repo, 'worktree', 'add', '-q', dir, 'master')
    sh(dir, 'commit', '-q', '--allow-empty', '-m', 'on master')
    expect(await wts.sweepMerged(idle, later())).toEqual([])
    expect(fs.existsSync(dir)).toBe(true)
  })
})

describe('checkout of the principal in the root folder', () => {
  const current = (): string => sh(repo, 'branch', '--show-current').trim()

  beforeEach(async () => {
    sh(repo, 'checkout', '-q', '-b', 'feat/x')
    await projects.setPrincipal(id, 'master')
  })

  it('checks out the principal in the root', async () => {
    const list = await wts.checkoutPrincipal(id)
    expect(current()).toBe('master')
    expect(list[0]).toMatchObject({ path: repo, branch: 'master', isMain: true })
  })

  it('refuses a dirty root', async () => {
    fs.writeFileSync(path.join(repo, 'a.txt'), 'a')
    fs.writeFileSync(path.join(repo, 'b.txt'), 'b')
    await expect(wts.checkoutPrincipal(id)).rejects.toThrow('A pasta raiz tem 2 arquivo(s) alterados sem commit. Faça commit/stash antes.')
    expect(current()).toBe('feat/x')
  })

  it('refuses a dirty root with one changed file', async () => {
    fs.writeFileSync(path.join(repo, 'f.txt'), 'v1')
    sh(repo, 'add', 'f.txt')
    sh(repo, 'commit', '-q', '-m', 'f')
    fs.writeFileSync(path.join(repo, 'f.txt'), 'v2')
    await expect(wts.checkoutPrincipal(id)).rejects.toThrow('A pasta raiz tem 1 arquivo(s) alterados sem commit. Faça commit/stash antes.')
    expect(current()).toBe('feat/x')
  })

  it('refuses a principal that is not a local branch', async () => {
    // Only `origin/staging` exists: a plain `git checkout staging` would create the local branch from it.
    await projects.setPrincipal(id, null)
    originHead('staging')
    await expect(wts.checkoutPrincipal(id)).rejects.toThrow('Branch local não encontrada: staging')
    expect(current()).toBe('feat/x')
    expect(sh(repo, 'branch', '--list', 'staging').trim()).toBe('')
  })

  it("surfaces git's error", async () => {
    // git refuses a branch already checked out in another worktree.
    sh(repo, 'worktree', 'add', '-q', path.join(tmp, 'master-wt'), 'master')
    await expect(wts.checkoutPrincipal(id)).rejects.toThrow(/'master' is already (used by worktree|checked out) at/)
    expect(current()).toBe('feat/x')
  })
})
