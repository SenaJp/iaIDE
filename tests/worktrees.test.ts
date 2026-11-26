import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { CleanupService } from '../src/main/services/cleanup'
import { ProjectService, WorktreeService, parseStatusV2, slugify } from '../src/main/services/git'
import { claudeCommand, cleanEnv } from '../src/main/services/pty'
import { stateFor } from '../src/main/services/hookBridge'

let tmp: string
let repo: string
let db: Db

const sh = (cwd: string, ...args: string[]): string => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' })

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-git-')))
  repo = path.join(tmp, 'demo')
  fs.mkdirSync(repo)
  sh(repo, 'init', '-q', '-b', 'main')
  sh(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init')
  db = openDb(':memory:')
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('worktrees', () => {
  it('slugifies titles with accents', () => {
    expect(slugify('Correção do Login!')).toBe('correcao-do-login')
    expect(slugify('feat/novo fluxo')).toBe('feat/novo-fluxo')
  })

  it('creates, lists, reports status and removes a worktree', async () => {
    const projects = new ProjectService(db)
    const wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
    const p = await projects.add(path.join(repo))
    expect(p.name).toBe('demo')

    const wt = await wts.create(p.id, 'Nova demanda', 'main', true)
    expect(wt.branch).toBe('nova-demanda')
    expect(wt.ephemeral).toBe(true)
    expect(wt.title).toBe('Nova demanda')
    expect(wt.path).toBe(path.join(tmp, 'wt-data', 'demo', 'nova-demanda'))

    const list = await wts.list(p.id)
    expect(list.map((w) => w.isMain)).toEqual([true, false])
    expect(wts.locate(path.join(wt.path, 'src'))?.path).toBe(wt.path)

    fs.writeFileSync(path.join(wt.path, 'a.txt'), 'x')
    expect((await wts.status(wt.path)).dirty).toBe(1)

    await expect(wts.remove(wt.path, false)).rejects.toThrow()
    await wts.remove(wt.path, true)
    expect(await wts.list(p.id)).toHaveLength(1)
  })

  it('creates a worktree while another one has its folder deleted outside git', async () => {
    const projects = new ProjectService(db)
    const wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
    const p = await projects.add(repo)
    const gone = path.join(tmp, 'gone')
    sh(repo, 'worktree', 'add', '-q', '-b', 'gone', gone)
    fs.rmSync(gone, { recursive: true, force: true })

    const wt = await wts.create(p.id, 'Nova', undefined, true)
    expect(wt.branch).toBe('nova')
  })

  it('registers the main repo when a linked worktree is picked', async () => {
    const projects = new ProjectService(db)
    const wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
    const p = await projects.add(repo)
    const wt = await wts.create(p.id, 'x', undefined, true)
    const again = await projects.add(wt.path)
    expect(again.id).toBe(p.id)
  })

  it('creates a non-isolated demand as a branch in the main repo, without a folder', async () => {
    const projects = new ProjectService(db)
    const wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
    const p = await projects.add(repo)
    const wt = await wts.create(p.id, 'Só branch', undefined, false)
    expect(wt).toMatchObject({ path: repo, isMain: true, branch: 'so-branch', ephemeral: false })
    expect(fs.existsSync(path.join(tmp, 'wt-data'))).toBe(false)

    fs.writeFileSync(path.join(repo, 'a.txt'), 'x')
    await expect(wts.create(p.id, 'Outra', undefined, false)).rejects.toThrow(/sem commit/)
  })

  it('sweeps finished ephemeral worktrees, keeping busy, dirty and other ones', async () => {
    const projects = new ProjectService(db)
    const wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
    const p = await projects.add(repo)
    const done = await wts.create(p.id, 'done', undefined, true)
    const dirty = await wts.create(p.id, 'dirty', undefined, true)
    const busy = await wts.create(p.id, 'busy', undefined, true)
    fs.writeFileSync(path.join(dirty.path, 'a.txt'), 'x')

    // Scoped to another worktree: nothing else is touched.
    expect((await wts.sweep(() => false, dirty.path + '/src')).size).toBe(0)
    expect(fs.existsSync(done.path)).toBe(true)

    const removed = await wts.sweep((w) => w === busy.path)
    expect(removed.get(p.id)).toEqual([done.path])
    expect(fs.existsSync(done.path)).toBe(false)
    expect(sh(repo, 'branch', '--list', 'done').trim()).toContain('done')
    expect((await wts.list(p.id)).map((w) => w.path)).toEqual([repo, busy.path, dirty.path])
  })

  it('parses porcelain v2 status', () => {
    const s = parseStatusV2('# branch.oid abc\n# branch.head x\n# branch.upstream origin/x\n# branch.ab +2 -1\n1 .M N... a\n? b\n')
    expect(s).toEqual({ dirty: 2, ahead: 2, behind: 1, upstream: 'origin/x' })
  })
})

const commit = (cwd: string, msg: string, env: Record<string, string> = {}): void => {
  fs.writeFileSync(path.join(cwd, `${msg}.txt`), msg)
  sh(cwd, 'add', '.')
  execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', msg], { env: { ...process.env, ...env } })
}
const hasBranch = (name: string): boolean => sh(repo, 'branch', '--list', name).trim() !== ''

describe('cleanup git facts', () => {
  let projects: ProjectService
  const setup = async (): Promise<{ wts: WorktreeService; id: string }> => {
    projects = new ProjectService(db)
    const wts = new WorktreeService(db, projects, path.join(tmp, 'wt-data'))
    return { wts, id: (await projects.add(repo)).id }
  }

  /** The cleanup wired to real git like `index.ts`, with no chats, a month ahead: every worktree here is old at 7 days. */
  const realCleanup = (wts: WorktreeService): CleanupService =>
    new CleanupService({
      projects: () => projects.list(),
      worktrees: (pid) => wts.list(pid),
      dirty: (p) => wts.hasChanges(p),
      isMerged: (pid, b) => wts.isMerged(pid, b),
      protectedBranches: (pid) => wts.protectedBranches(pid),
      lastGitActivity: (p) => wts.lastGitActivity(p),
      removeWithBranch: (pid, p, b) => wts.removeWithBranch(pid, p, b),
      sessionsUnder: () => [],
      openSessions: () => new Set(),
      busy: () => false,
      trash: async () => undefined,
      now: () => Date.now() + 30 * 86_400_000
    })

  it('main branch comes from origin HEAD, then main, then master', async () => {
    const { wts, id } = await setup()
    expect(await wts.mainBranch(id)).toBe('main')
    sh(repo, 'update-ref', 'refs/remotes/origin/trunk', 'HEAD')
    sh(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk')
    expect(await wts.mainBranch(id)).toBe('trunk')
    sh(repo, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD')
    sh(repo, 'branch', '-m', 'main', 'master')
    expect(await wts.mainBranch(id)).toBe('master')
  })

  it('no main branch means nothing is merged', async () => {
    const { wts, id } = await setup()
    const wt = await wts.create(id, 'feat', undefined, true)
    expect(await wts.isMerged(id, 'feat')).toBe(true)
    sh(repo, 'branch', '-m', 'main', 'trunk')
    expect(await wts.mainBranch(id)).toBeNull()
    // The fresh branch sits on trunk's commit, yet without a main branch nothing counts as merged.
    expect(await wts.isMerged(id, 'feat')).toBe(false)
    expect(fs.existsSync(wt.path)).toBe(true)
  })

  it('tells merged from unmerged branches', async () => {
    const { wts, id } = await setup()
    const wt = await wts.create(id, 'feat', undefined, true)
    commit(wt.path, 'work')
    expect(await wts.isMerged(id, 'feat')).toBe(false)
    // Merged only in the remote copy of main (merged on GitHub, main not pulled).
    sh(repo, 'update-ref', 'refs/remotes/origin/main', 'refs/heads/feat')
    expect(await wts.isMerged(id, 'feat')).toBe(true)
    sh(repo, 'update-ref', '-d', 'refs/remotes/origin/main')
    expect(await wts.isMerged(id, 'feat')).toBe(false)
    sh(repo, 'merge', '-q', '--ff-only', 'feat')
    expect(await wts.isMerged(id, 'feat')).toBe(true)
    expect(await wts.isMerged(id, 'missing')).toBe(false)
  })

  it('reads the tip commit time and the HEAD reflog mtime', async () => {
    const { wts, id } = await setup()
    const wt = await wts.create(id, 'feat', undefined, true)
    commit(wt.path, 'work', { GIT_COMMITTER_DATE: '@1700000000 +0000' })
    const log = sh(wt.path, 'rev-parse', '--git-path', 'logs/HEAD').trim()
    fs.utimesSync(path.resolve(wt.path, log), 1_700_000_500, 1_700_000_500)
    expect(await wts.lastGitActivity(wt.path)).toEqual({ commitAt: 1_700_000_000_000, reflogAt: 1_700_000_500_000 })
    fs.rmSync(wt.path, { recursive: true, force: true })
    expect(await wts.lastGitActivity(wt.path)).toEqual({ commitAt: null, reflogAt: null })
  })

  it('reports changes including untracked but not ignored files', async () => {
    const { wts, id } = await setup()
    const wt = await wts.create(id, 'feat', undefined, true)
    fs.writeFileSync(path.join(wt.path, '.gitignore'), 'build/\n')
    sh(wt.path, 'add', '.gitignore')
    sh(wt.path, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'ignore')
    fs.mkdirSync(path.join(wt.path, 'build'))
    fs.writeFileSync(path.join(wt.path, 'build', 'out.js'), 'x')
    expect(await wts.hasChanges(wt.path)).toBe(false)
    sh(repo, 'config', 'status.showUntrackedFiles', 'no')
    fs.writeFileSync(path.join(wt.path, 'new.txt'), 'x')
    expect(await wts.hasChanges(wt.path)).toBe(true)
  })

  it('removes a merged worktree and its branch', async () => {
    const { wts, id } = await setup()
    const wt = await wts.create(id, 'feat', undefined, true)
    commit(wt.path, 'work')
    sh(repo, 'merge', '-q', '--ff-only', 'feat')
    const dirty = await wts.create(id, 'dirty', undefined, true)
    fs.writeFileSync(path.join(dirty.path, 'a.txt'), 'x')

    expect(await wts.removeWithBranch(id, wt.path, 'feat')).toEqual({ branchDeleted: true })
    expect(fs.existsSync(wt.path)).toBe(false)
    expect(hasBranch('feat')).toBe(false)
    expect(db.prepare('SELECT path FROM worktree_meta WHERE path = ?').get(wt.path)).toBeUndefined()
    expect((await wts.list(id)).map((w) => w.path)).toEqual([repo, dirty.path])

    // Never forced: git refuses a worktree with changes, and folder, branch and record stay.
    await expect(wts.removeWithBranch(id, dirty.path, 'dirty')).rejects.toThrow()
    expect(fs.existsSync(path.join(dirty.path, 'a.txt'))).toBe(true)
    expect(hasBranch('dirty')).toBe(true)
    expect(db.prepare('SELECT path FROM worktree_meta WHERE path = ?').get(dirty.path)).toBeTruthy()
    await expect(wts.removeWithBranch(id, repo, 'main')).rejects.toThrow(/principal/)
  })

  it('keeps a branch git refuses to delete', async () => {
    const { wts, id } = await setup()
    const wt = await wts.create(id, 'feat', undefined, true)
    commit(wt.path, 'work')
    sh(repo, 'merge', '-q', '--ff-only', 'feat')
    // The main checkout sits on a branch from before the merge: `branch -d` checks against HEAD and refuses.
    sh(repo, 'checkout', '-q', '-b', 'old', 'main~1')
    expect(await wts.removeWithBranch(id, wt.path, 'feat')).toEqual({ branchDeleted: false })
    expect(fs.existsSync(wt.path)).toBe(false)
    expect(hasBranch('feat')).toBe(true)
    expect((await wts.list(id)).map((w) => w.path)).toEqual([repo])
  })

  it('cleanup keeps a worktree that holds another worktree', async () => {
    const { wts, id } = await setup()
    fs.writeFileSync(path.join(repo, '.gitignore'), 'nested/\n')
    commit(repo, 'ignore-nested')
    // `outer` is merged and clean; `outer/nested` is ignored by it, on `inner`, with a commit and an unsaved file.
    const outer = await wts.create(id, 'outer', undefined, true)
    const nested = path.join(outer.path, 'nested')
    sh(repo, 'worktree', 'add', '-q', '-b', 'inner', nested)
    commit(nested, 'inner-work')
    fs.writeFileSync(path.join(nested, 'precious.txt'), 'unsaved')
    expect(await wts.isMerged(id, 'outer')).toBe(true)
    expect(await wts.hasChanges(outer.path)).toBe(false)

    const preview = await realCleanup(wts).preview(7, {})
    expect(preview.remove).toEqual([])
    const r = await realCleanup(wts).run(7, {})
    expect(r.removed).toEqual([])
    expect(new Map(r.skipped.map((x) => [x.path, x.reason]))).toEqual(
      new Map([
        [outer.path, 'Contém outra worktree'],
        [nested, 'Alterações sem commit']
      ])
    )
    expect(fs.readFileSync(path.join(nested, 'precious.txt'), 'utf8')).toBe('unsaved')
    expect(hasBranch('outer')).toBe(true)
    expect(sh(repo, 'worktree', 'list', '--porcelain')).not.toContain('prunable')
  })

  it('cleanup keeps the worktree on the main branch', async () => {
    const { wts, id } = await setup()
    // The main checkout moves to `feature`, which contains `main`; a linked worktree checks `main` out.
    sh(repo, 'checkout', '-q', '-b', 'feature')
    const onMain = path.join(tmp, 'on-main')
    sh(repo, 'worktree', 'add', '-q', onMain, 'main')
    expect(await wts.isMerged(id, 'main')).toBe(true)

    const r = await realCleanup(wts).run(7, {})
    expect(r.removed).toEqual([])
    expect(r.skipped.map((x) => [x.path, x.reason])).toEqual([[onMain, 'Branch principal']])
    expect(fs.existsSync(onMain)).toBe(true)
    expect(hasBranch('main')).toBe(true)

    // Defence in depth: removing that folder directly never runs `branch -d` on the main branch.
    expect(await wts.removeWithBranch(id, onMain, 'main')).toEqual({ branchDeleted: false })
    expect(fs.existsSync(onMain)).toBe(false)
    expect(hasBranch('main')).toBe(true)
    expect(await wts.mainBranch(id)).toBe('main')
  })

  it('cleanup measures against the chosen principal and keeps both principal and default', async () => {
    const { wts, id } = await setup()
    sh(repo, 'checkout', '-q', '-b', 'develop')
    await projects.setPrincipal(id, 'develop')
    expect(await wts.protectedBranches(id)).toEqual(['develop', 'main'])
    const inDevelop = await wts.create(id, 'in-develop', undefined, true)
    commit(inDevelop.path, 'dev-work')
    sh(repo, 'merge', '-q', '--ff-only', 'in-develop')
    // Merged only into main's remote copy: counted as merged when main was the yardstick, not now.
    const inMain = await wts.create(id, 'in-main', 'main', true)
    commit(inMain.path, 'main-work')
    sh(repo, 'update-ref', 'refs/remotes/origin/main', 'refs/heads/in-main')
    // `main` itself, clean and inside develop's history: merged, yet the detected default stays.
    const mainWt = path.join(tmp, 'main-wt')
    sh(repo, 'worktree', 'add', '-q', mainWt, 'main')
    expect(await wts.isMerged(id, 'main')).toBe(true)

    const r = await realCleanup(wts).run(7, {})
    expect(r.removed.map((x) => x.path)).toEqual([inDevelop.path])
    expect(new Map(r.skipped.map((x) => [x.path, x.reason]))).toEqual(
      new Map([
        [inMain.path, 'Commits fora da main'],
        [mainWt, 'Branch principal']
      ])
    )
    expect(hasBranch('in-develop')).toBe(false)
    expect(await wts.removeWithBranch(id, mainWt, 'main')).toEqual({ branchDeleted: false })
    expect(hasBranch('main')).toBe(true)
  })

  it('removes a worktree whose folder is gone', async () => {
    const { wts, id } = await setup()
    const wt = await wts.create(id, 'feat', undefined, true)
    fs.rmSync(wt.path, { recursive: true, force: true })
    expect(await wts.hasChanges(wt.path)).toBe(false)
    expect(await wts.removeWithBranch(id, wt.path, 'feat')).toEqual({ branchDeleted: true })
    expect(sh(repo, 'worktree', 'list', '--porcelain')).not.toContain(wt.path)
    expect(hasBranch('feat')).toBe(false)
    expect(db.prepare('SELECT path FROM worktree_meta WHERE path = ?').get(wt.path)).toBeUndefined()
  })
})

describe('main branch chat', () => {
  const service = (): { projects: ProjectService; wts: WorktreeService } => {
    const projects = new ProjectService(db)
    return { projects, wts: new WorktreeService(db, projects, path.join(tmp, 'wt-data')) }
  }
  /** A clone of `repo` with `origin/HEAD` set, on a feature branch. */
  const cloneOnFeature = (): string => {
    const clone = path.join(tmp, 'clone')
    execFileSync('git', ['clone', '-q', repo, clone])
    sh(clone, 'checkout', '-q', '-b', 'feat')
    return clone
  }

  it('main branch chat uses the worktree already on main', async () => {
    const { projects, wts } = service()
    const p = await projects.add(repo)
    expect(await wts.mainBranchPath(p.id)).toBe(repo)
    expect(await wts.list(p.id)).toHaveLength(1)
  })

  it('main branch chat uses the worktree already on main when it is not the principal', async () => {
    const { projects, wts } = service()
    sh(repo, 'checkout', '-q', '-b', 'feat')
    const other = path.join(tmp, 'other')
    sh(repo, 'worktree', 'add', '-q', other, 'main')
    const p = await projects.add(repo)
    expect(await wts.mainBranchPath(p.id)).toBe(other)
    expect(await wts.list(p.id)).toHaveLength(2)
  })

  it('main branch chat creates an ephemeral main worktree', async () => {
    const { projects, wts } = service()
    sh(repo, 'checkout', '-q', '-b', 'feat')
    const p = await projects.add(repo)
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'demo', 'main'))
    const created = (await wts.list(p.id)).find((w) => w.path === dir)
    expect(created).toMatchObject({ branch: 'main', title: 'main', ephemeral: true, isMain: false })
  })

  it('main branch chat leaves the principal branch alone', async () => {
    const { projects, wts } = service()
    sh(repo, 'checkout', '-q', '-b', 'feat')
    fs.writeFileSync(path.join(repo, 'wip.txt'), 'x')
    const p = await projects.add(repo)
    await wts.mainBranchPath(p.id)
    expect(sh(repo, 'branch', '--show-current').trim()).toBe('feat')
    expect(fs.readFileSync(path.join(repo, 'wip.txt'), 'utf8')).toBe('x')
    expect((await wts.list(p.id)).find((w) => w.isMain)?.branch).toBe('feat')
  })

  it('main branch chat reuses the created worktree', async () => {
    const { projects, wts } = service()
    sh(repo, 'checkout', '-q', '-b', 'feat')
    const p = await projects.add(repo)
    const first = await wts.mainBranchPath(p.id)
    expect(await wts.mainBranchPath(p.id)).toBe(first)
    expect(await wts.list(p.id)).toHaveLength(2)
  })

  it('main branch chat follows origin HEAD', async () => {
    const { projects, wts } = service()
    sh(repo, 'branch', 'develop')
    sh(repo, 'symbolic-ref', 'HEAD', 'refs/heads/develop')
    const clone = cloneOnFeature()
    sh(clone, 'branch', 'main', 'origin/main')
    const p = await projects.add(clone)
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'clone', 'develop'))
    expect((await wts.list(p.id)).find((w) => w.path === dir)?.branch).toBe('develop')
  })

  it('main branch chat tracks a remote-only branch', async () => {
    const { projects, wts } = service()
    const clone = cloneOnFeature()
    sh(clone, 'branch', '-q', '-D', 'main')
    const p = await projects.add(clone)
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'clone', 'main'))
    expect(sh(dir, 'branch', '--show-current').trim()).toBe('main')
    expect(sh(dir, 'rev-parse', '--abbrev-ref', 'main@{upstream}').trim()).toBe('origin/main')
  })

  it('main branch chat without a principal branch', async () => {
    const { projects, wts } = service()
    const solo = path.join(tmp, 'solo')
    fs.mkdirSync(solo)
    sh(solo, 'init', '-q', '-b', 'trunk')
    sh(solo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init')
    const p = await projects.add(solo)
    await expect(wts.mainBranchPath(p.id)).rejects.toThrow('solo não tem branch main/master')
    expect(await wts.list(p.id)).toHaveLength(1)
    expect(fs.existsSync(path.join(tmp, 'wt-data'))).toBe(false)
  })

  it('main branch chat refuses an existing folder', async () => {
    const { projects, wts } = service()
    sh(repo, 'checkout', '-q', '-b', 'feat')
    // Empty on purpose: git itself would create a worktree inside an empty folder.
    const dir = path.join(tmp, 'wt-data', 'demo', 'main')
    fs.mkdirSync(dir, { recursive: true })
    const p = await projects.add(repo)
    await expect(wts.mainBranchPath(p.id)).rejects.toThrow(`Diretório já existe: ${dir}`)
    expect(fs.readdirSync(dir)).toEqual([])
    expect(await wts.list(p.id)).toHaveLength(1)
  })

  it('main branch chat recreates a worktree whose folder is gone', async () => {
    const { projects, wts } = service()
    sh(repo, 'checkout', '-q', '-b', 'feat')
    const gone = path.join(tmp, 'gone')
    sh(repo, 'worktree', 'add', '-q', gone, 'main')
    fs.rmSync(gone, { recursive: true, force: true })
    const p = await projects.add(repo)
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'demo', 'main'))
    expect(fs.existsSync(dir)).toBe(true)
    expect((await wts.list(p.id)).map((w) => `${w.branch}@${w.path}`)).toEqual([`feat@${repo}`, `main@${dir}`])
  })

  it('main branch chat follows the chosen principal', async () => {
    const { projects, wts } = service()
    sh(repo, 'branch', 'staging')
    sh(repo, 'checkout', '-q', '-b', 'feat')
    const p = await projects.add(repo)
    await projects.setPrincipal(p.id, 'staging')
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'demo', 'staging'))
    expect((await wts.list(p.id)).find((w) => w.path === dir)?.branch).toBe('staging')
    expect(sh(repo, 'branch', '--show-current').trim()).toBe('feat')
  })

  it('main branch chat prefers main over master', async () => {
    const { projects, wts } = service()
    sh(repo, 'branch', 'master')
    sh(repo, 'checkout', '-q', '-b', 'feat')
    const p = await projects.add(repo)
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'demo', 'main'))
    expect((await wts.list(p.id)).find((w) => w.path === dir)?.branch).toBe('main')
  })

  it('main branch chat uses master when there is no main', async () => {
    const { projects, wts } = service()
    sh(repo, 'branch', '-m', 'main', 'master')
    const p = await projects.add(repo)
    expect(await wts.mainBranchPath(p.id)).toBe(repo)
    sh(repo, 'checkout', '-q', '-b', 'feat')
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'demo', 'master'))
    expect((await wts.list(p.id)).find((w) => w.path === dir)?.branch).toBe('master')
  })

  it('main branch chat replaces slashes in the folder name', async () => {
    const { projects, wts } = service()
    sh(repo, 'branch', 'release/2026')
    sh(repo, 'symbolic-ref', 'HEAD', 'refs/heads/release/2026')
    const clone = cloneOnFeature()
    const p = await projects.add(clone)
    const dir = await wts.mainBranchPath(p.id)
    expect(dir).toBe(path.join(tmp, 'wt-data', 'clone', 'release-2026'))
    expect((await wts.list(p.id)).find((w) => w.path === dir)).toMatchObject({ branch: 'release/2026', title: 'release/2026' })
  })
})

describe('pty + hooks', () => {
  it('builds claude commands with quoted args', () => {
    expect(claudeCommand({ mode: 'new' }, 'abc', "/tmp/it's.json")).toBe("claude --session-id 'abc' --settings '/tmp/it'\\''s.json'")
    expect(claudeCommand({ mode: 'resume' }, 'abc', null)).toBe("claude --resume 'abc'")
    expect(claudeCommand({ mode: 'shell' }, 'abc', null)).toBeNull()
  })

  it('strips inherited Claude Code session markers but keeps user config', () => {
    const env = cleanEnv({ CLAUDECODE: '1', CLAUDE_CODE_CHILD_SESSION: '1', CLAUDE_CODE_SESSION_ID: 'x', CLAUDE_CODE_USE_BEDROCK: '1', PATH: '/bin' })
    expect(env).toEqual({ CLAUDE_CODE_USE_BEDROCK: '1', PATH: '/bin' })
  })

  it('maps hook events to live states', () => {
    expect(stateFor('PreToolUse', 'idle')).toBe('running')
    expect(stateFor('Notification', 'running')).toBe('waiting')
    expect(stateFor('Stop', 'running')).toBe('idle')
    expect(stateFor('Weird', 'waiting')).toBe('waiting')
  })
})
