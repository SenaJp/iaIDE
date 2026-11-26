import { describe, expect, it } from 'vitest'
import { CleanupService, type CleanupSession } from '../src/main/services/cleanup'
import type { Pending } from '../src/shared/attention'
import { openTabSessions } from '../src/shared/cleanup'

const DAY = 86_400_000
const NOW = 1_800_000_000_000
const ago = (days: number): number => NOW - days * DAY

interface FakeWt {
  path: string
  title: string
  branch: string | null
  isMain: boolean
  locked: boolean
  dirty: boolean
  merged: boolean
  commitAt: number | null
  reflogAt: number | null
}

const wt = (path: string, f: Partial<FakeWt> = {}): FakeWt => ({
  path,
  title: path.split('/').pop()!,
  branch: path.split('/').pop()!,
  isMain: false,
  locked: false,
  dirty: false,
  merged: true,
  commitAt: ago(20),
  reflogAt: ago(20),
  ...f
})

const session = (sessionId: string, cwd: string, lastAt: number, pinned = false): CleanupSession => ({ sessionId, cwd, title: `Chat ${sessionId}`, lastAt, pinned })

/** Two projects: `alpha` (main /a, old merged /wt/a1, recent /wt/a2, old dirty /wt/a3) and `beta` (main /b, old merged /wt/b1). */
function world() {
  const projects = [
    { id: 'p1', name: 'alpha', repoPath: '/a' },
    { id: 'p2', name: 'beta', repoPath: '/b' }
  ]
  const trees: Record<string, FakeWt[]> = {
    p1: [
      wt('/a', { isMain: true, branch: 'main', commitAt: ago(100), reflogAt: ago(100) }),
      wt('/wt/a1'),
      wt('/wt/a2', { commitAt: ago(1) }),
      wt('/wt/a3', { dirty: true, title: 'Login novo' })
    ],
    p2: [wt('/b', { isMain: true, branch: 'main' }), wt('/wt/b1')]
  }
  let sessions: CleanupSession[] = [
    session('main-old', '/a/src', ago(10)),
    session('main-new', '/a', ago(2)),
    session('main-pinned', '/a', ago(30), true),
    session('a1-old', '/wt/a1', ago(12)),
    session('a3-old', '/wt/a3', ago(9)),
    session('a3-older', '/wt/a3/lib', ago(15)),
    session('b-old', '/b', ago(40)),
    session('b1-old', '/wt/b1', ago(8))
  ]
  const busy = new Set<string>()
  const open = new Set<string>()
  const failRemove = new Set<string>()
  const failDirty = new Set<string>()
  const failMerged = new Set<string>()
  const removeCalls: string[] = []
  const failTrash = new Set<string>()
  const trashed: string[] = []
  const branchesDeleted: string[] = []
  const under = (cwd: string, root: string): boolean => cwd === root || cwd.startsWith(root + '/')
  const find = (p: string): FakeWt | undefined => Object.values(trees).flat().find((w) => w.path === p)
  const svc = new CleanupService({
    projects: () => projects,
    worktrees: async (id) => {
      if (!trees[id]) throw new Error('fatal: not a git repository')
      return trees[id].map(({ path, title, branch, isMain, locked }) => ({ path, title, branch, isMain, locked }))
    },
    dirty: async (p) => {
      if (failDirty.has(p)) throw new Error('fatal: unable to read index')
      return find(p)!.dirty
    },
    protectedBranches: async () => ['main'],
    isMerged: async (_id, branch) => {
      if (failMerged.has(branch)) throw new Error('fatal: bad object')
      return Object.values(trees).flat().find((w) => w.branch === branch)!.merged
    },
    lastGitActivity: async (p) => ({ commitAt: find(p)!.commitAt, reflogAt: find(p)!.reflogAt }),
    removeWithBranch: async (id, p, branch) => {
      removeCalls.push(p)
      if (failRemove.has(p)) throw new Error('fatal: cannot remove')
      trees[id] = trees[id].filter((w) => w.path !== p)
      branchesDeleted.push(branch)
      return { branchDeleted: true }
    },
    sessionsUnder: (roots) => sessions.filter((s) => roots.some((r) => under(s.cwd, r))),
    openSessions: () => open,
    busy: (p) => busy.has(p),
    trash: async (id) => {
      if (failTrash.has(id)) throw new Error('trash failed')
      sessions = sessions.filter((s) => s.sessionId !== id)
      trashed.push(id)
    },
    now: () => NOW
  })
  return {
    svc,
    projects,
    trees,
    busy,
    open,
    failRemove,
    failDirty,
    failMerged,
    removeCalls,
    failTrash,
    trashed,
    branchesDeleted,
    find,
    sessions: () => sessions.map((s) => s.sessionId),
    addSession: (s: CleanupSession) => (sessions = [...sessions, s])
  }
}

const none: Record<string, Pending> = {}

describe('CleanupService', () => {
  it('preview lists old chats and worktrees of every project', async () => {
    const w = world()
    const p = await w.svc.preview(7, none)
    expect(p.days).toBe(7)
    expect(p.remove).toEqual([
      { projectId: 'p1', projectName: 'alpha', path: '/wt/a1', title: 'a1', branch: 'a1' },
      { projectId: 'p2', projectName: 'beta', path: '/wt/b1', title: 'b1', branch: 'b1' }
    ])
    expect(p.skipped).toEqual([
      { projectId: 'p1', projectName: 'alpha', path: '/wt/a3', title: 'Login novo', branch: 'a3', reason: 'Alterações sem commit', latestChat: { sessionId: 'a3-old' } }
    ])
    // Chats of the kept /wt/a3 stay; pinned and recent ones too.
    expect(p.chats).toEqual([
      { sessionId: 'main-old', title: 'Chat main-old', worktreePath: '/a' },
      { sessionId: 'a1-old', title: 'Chat a1-old', worktreePath: '/wt/a1' },
      { sessionId: 'b-old', title: 'Chat b-old', worktreePath: '/b' },
      { sessionId: 'b1-old', title: 'Chat b1-old', worktreePath: '/wt/b1' }
    ])
    // A longer limit shrinks the lists.
    const p30 = await w.svc.preview(30, none)
    expect(p30.remove).toEqual([])
    expect(p30.skipped).toEqual([])
    expect(p30.chats.map((c) => c.sessionId)).toEqual(['b-old'])
  })

  it('preview counts the newest chat in the worktree age', async () => {
    const w = world()
    w.addSession(session('a1-new', '/wt/a1/src', ago(3)))
    const p = await w.svc.preview(7, none)
    expect(p.remove.map((r) => r.path)).toEqual(['/wt/b1'])
    expect(p.chats.map((c) => c.sessionId)).toContain('a1-old')
  })

  it('preview spares open, waiting and unread chats', async () => {
    const w = world()
    w.open.add('main-old')
    const p = await w.svc.preview(7, { 'a1-old': 'waiting', 'b-old': 'unread', 'b1-old': null })
    expect(p.chats.map((c) => c.sessionId)).toEqual(['b1-old'])
  })

  it('spares chats whose tab outlived its claude process', async () => {
    const w = world()
    // main-old's tab is still on screen, but its process exited: main lists no terminal for it.
    const tabs = openTabSessions([
      { sessionId: 'main-old' },
      { sessionId: null }
    ])
    w.open.add('b-old')
    const p = await w.svc.preview(7, none, tabs)
    expect(p.chats.map((c) => c.sessionId)).toEqual(['a1-old', 'b1-old'])
    await w.svc.run(7, none, tabs)
    expect([...w.trashed].sort()).toEqual(['a1-old', 'b1-old'])
    expect(w.sessions()).toEqual(expect.arrayContaining(['main-old', 'b-old']))
  })

  it('preview keeps busy, locked, detached and unmerged worktrees with their reason', async () => {
    const w = world()
    w.busy.add('/wt/a1')
    w.find('/wt/b1')!.merged = false
    w.trees.p1.push(wt('/wt/a4', { locked: true }), wt('/wt/a5', { branch: null }))
    const p = await w.svc.preview(7, none)
    expect(p.remove).toEqual([])
    expect(p.skipped.map((s) => [s.path, s.reason, s.latestChat])).toEqual([
      ['/wt/a1', 'Terminal aberto', { sessionId: 'a1-old' }],
      ['/wt/a3', 'Alterações sem commit', { sessionId: 'a3-old' }],
      ['/wt/a4', 'Travada', null],
      ['/wt/a5', 'Sem branch', null],
      ['/wt/b1', 'Commits fora da main', { sessionId: 'b1-old' }]
    ])
    expect(p.chats.map((c) => c.sessionId)).toEqual(['main-old', 'b-old'])
  })

  it('preview keeps a worktree with another known root inside it', async () => {
    const w = world()
    // A nested worktree of the same project, and the repo of a project with no worktree list (git fails on it).
    w.trees.p1.push(wt('/wt/a1/nested', { dirty: true }))
    w.projects.push({ id: 'p3', name: 'gamma', repoPath: '/wt/b1/vendor' })
    const p = await w.svc.preview(7, none)
    expect(p.remove).toEqual([])
    expect(p.skipped.map((s) => [s.path, s.reason])).toEqual([
      ['/wt/a1', 'Contém outra worktree'],
      ['/wt/a3', 'Alterações sem commit'],
      ['/wt/a1/nested', 'Alterações sem commit'],
      ['/wt/b1', 'Contém outra worktree']
    ])
  })

  it('preview clamps days it is sent', async () => {
    const w = world()
    expect((await w.svc.preview(0, none)).days).toBe(1)
    expect((await w.svc.preview(99_999, none)).days).toBe(3650)
  })

  it('run recomputes and cleans the preview', async () => {
    const w = world()
    const before = await w.svc.preview(7, none)
    expect(before.remove.map((r) => r.path)).toEqual(['/wt/a1', '/wt/b1'])
    // Between the preview and "Limpar": /wt/b1 got a change and a new old chat appeared.
    w.find('/wt/b1')!.dirty = true
    w.addSession(session('late', '/a', ago(11)))
    const r = await w.svc.run(7, none)
    expect(r.removed).toEqual([{ projectId: 'p1', projectName: 'alpha', path: '/wt/a1', title: 'a1', branch: 'a1', branchDeleted: true }])
    expect(r.skipped.map((s) => [s.path, s.reason])).toEqual([
      ['/wt/a3', 'Alterações sem commit'],
      ['/wt/b1', 'Alterações sem commit']
    ])
    expect(w.trees.p1.map((t) => t.path)).toEqual(['/a', '/wt/a2', '/wt/a3'])
    expect(w.trees.p2.map((t) => t.path)).toEqual(['/b', '/wt/b1'])
    expect(w.branchesDeleted).toEqual(['a1'])
    expect([...w.trashed].sort()).toEqual(['a1-old', 'b-old', 'late', 'main-old'])
    expect(r.trashedChats).toBe(4)
  })

  it('run trashes the selected chats', async () => {
    const w = world()
    const r = await w.svc.run(7, { 'b-old': 'unread' })
    expect([...w.trashed].sort()).toEqual(['a1-old', 'b1-old', 'main-old'])
    expect(r.trashedChats).toBe(3)
    expect(w.sessions().sort()).toEqual(['a3-old', 'a3-older', 'b-old', 'main-new', 'main-pinned'])
    expect(r.removed.map((x) => x.path)).toEqual(['/wt/a1', '/wt/b1'])
  })

  it('failed removal is reported and the rest goes on', async () => {
    const w = world()
    w.failRemove.add('/wt/a1')
    const r = await w.svc.run(7, none)
    expect(r.removed.map((x) => x.path)).toEqual(['/wt/b1'])
    expect(r.skipped).toEqual([
      { projectId: 'p1', projectName: 'alpha', path: '/wt/a3', title: 'Login novo', branch: 'a3', reason: 'Alterações sem commit', latestChat: { sessionId: 'a3-old' } },
      { projectId: 'p1', projectName: 'alpha', path: '/wt/a1', title: 'a1', branch: 'a1', reason: 'Alterações sem commit', latestChat: { sessionId: 'a1-old' } }
    ])
    // The chat of the worktree that stayed stays with it.
    expect([...w.trashed].sort()).toEqual(['b-old', 'b1-old', 'main-old'])
    expect(w.trees.p1.map((t) => t.path)).toContain('/wt/a1')
  })

  it('fail-safe: an unreadable git status keeps the worktree', async () => {
    const w = world()
    w.failDirty.add('/wt/a1').add('/wt/b1')
    const p = await w.svc.preview(7, none)
    expect(p.remove).toEqual([])
    const r = await w.svc.run(7, none)
    expect(r.removed).toEqual([])
    expect(r.skipped.map((s) => [s.path, s.reason])).toEqual([
      ['/wt/a1', 'Alterações sem commit'],
      ['/wt/a3', 'Alterações sem commit'],
      ['/wt/b1', 'Alterações sem commit']
    ])
    expect(w.removeCalls).toEqual([])
    expect(w.trashed).not.toContain('a1-old')
  })

  it('fail-safe: an unreadable merge check keeps the worktree', async () => {
    const w = world()
    w.failMerged.add('a1').add('b1')
    const p = await w.svc.preview(7, none)
    expect(p.remove).toEqual([])
    const r = await w.svc.run(7, none)
    expect(r.removed).toEqual([])
    expect(r.skipped.map((s) => [s.path, s.reason])).toEqual([
      ['/wt/a1', 'Alterações sem commit'],
      ['/wt/a3', 'Alterações sem commit'],
      ['/wt/b1', 'Alterações sem commit']
    ])
    expect(w.removeCalls).toEqual([])
    expect(w.trashed).not.toContain('a1-old')
  })

  it('a failed trash goes on', async () => {
    const w = world()
    w.failTrash.add('main-old')
    const r = await w.svc.run(7, none)
    expect([...w.trashed].sort()).toEqual(['a1-old', 'b-old', 'b1-old'])
    expect(r.trashedChats).toBe(3)
    expect(w.sessions()).toContain('main-old')
  })
})
