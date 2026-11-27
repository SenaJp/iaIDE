import { describe, expect, it } from 'vitest'
import {
  DAYS_ERROR,
  DEFAULT_CLEANUP_DAYS,
  canClean,
  cleanBlocked,
  cleanupNotices,
  chatTarget,
  chatsToTrash,
  clampCleanupDays,
  containsOtherWorktree,
  isOld,
  isUnsavedWork,
  openTabSessions,
  openTargetOf,
  parseCleanupDays,
  pendingSessions,
  skippedNotice,
  worktreeActivity,
  worktreeOf,
  worktreeVerdict,
  type ChatFacts,
  type CleanupPreview,
  type WorktreeFacts, noticeChip } from '../src/shared/cleanup'
import { readInboxItem } from '../src/shared/attention'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import type { Preferences } from '../src/shared/types'

const DAY = 86_400_000
const NOW = 1_800_000_000_000

const chat = (c: Partial<ChatFacts> = {}): ChatFacts => ({
  sessionId: 's1',
  cwd: '/repo',
  lastAt: NOW - 10 * DAY,
  pinned: false,
  open: false,
  pending: null,
  ...c
})

const ids = (list: ChatFacts[]): string[] => list.map((c) => c.sessionId)

const facts = (f: Partial<WorktreeFacts> = {}): WorktreeFacts => ({
  isMain: false,
  branch: 'feat',
  locked: false,
  busy: false,
  dirty: false,
  merged: true,
  isMainBranch: false,
  nested: false,
  ...f
})

const preview = (p: Partial<CleanupPreview> = {}): CleanupPreview => ({ days: 7, chats: [], remove: [], skipped: [], ...p })

describe('cleanup days', () => {
  it('cleanup days default', () => {
    expect(DEFAULT_CLEANUP_DAYS).toBe(7)
    expect(DEFAULT_PREFERENCES.cleanupDays).toBe(7)
    // Profiles saved before the preference existed.
    const { cleanupDays: _drop, ...older } = DEFAULT_PREFERENCES
    expect(withDefaults(older as Partial<Preferences>).cleanupDays).toBe(7)
    expect(withDefaults(null).cleanupDays).toBe(7)
    expect(withDefaults({ cleanupDays: 30 }).cleanupDays).toBe(30)
  })

  it('cleanup days clamp', () => {
    expect(clampCleanupDays(30)).toBe(30)
    expect(clampCleanupDays(1)).toBe(1)
    expect(clampCleanupDays(3650)).toBe(3650)
    expect(clampCleanupDays(0)).toBe(1)
    expect(clampCleanupDays(-5)).toBe(1)
    expect(clampCleanupDays(3651)).toBe(3650)
    expect(clampCleanupDays(99999)).toBe(3650)
    expect(clampCleanupDays(7.4)).toBe(7)
    expect(clampCleanupDays(7.6)).toBe(8)
    expect(clampCleanupDays(0.2)).toBe(1)
    expect(clampCleanupDays('30')).toBe(7)
    expect(clampCleanupDays(undefined)).toBe(7)
    expect(clampCleanupDays(null)).toBe(7)
    expect(clampCleanupDays(Number.NaN)).toBe(7)
    // The stored preference goes through the same clamp.
    const stored = (v: unknown): number => withDefaults({ cleanupDays: v } as unknown as Partial<Preferences>).cleanupDays
    expect(stored(0)).toBe(1)
    expect(stored(5000)).toBe(3650)
    expect(stored(12.6)).toBe(13)
    expect(stored('30')).toBe(7)
    expect(stored(null)).toBe(7)
    expect(stored(3650)).toBe(3650)
  })

  it('days field validation', () => {
    expect(DAYS_ERROR).toBe('Informe um número inteiro de dias, de 1 a 3650')
    expect(parseCleanupDays('7')).toEqual({ ok: true, days: 7 })
    expect(parseCleanupDays(' 30 ')).toEqual({ ok: true, days: 30 })
    expect(parseCleanupDays('1')).toEqual({ ok: true, days: 1 })
    expect(parseCleanupDays('3650')).toEqual({ ok: true, days: 3650 })
    for (const bad of ['0', '3651', '-1', '1.5', '7,0', 'abc', '', '  ', '1e3', '+7']) {
      expect(parseCleanupDays(bad)).toEqual({ ok: false, error: 'Informe um número inteiro de dias, de 1 a 3650' })
    }
  })
})

describe('cleanup age', () => {
  it('boundary is not old', () => {
    expect(isOld(NOW - 7 * DAY, NOW, 7)).toBe(false)
    expect(isOld(NOW - 7 * DAY - 1, NOW, 7)).toBe(true)
    expect(isOld(NOW - 7 * DAY + 1, NOW, 7)).toBe(false)
  })

  it('worktree activity and age', () => {
    // The latest of the tip commit, the HEAD reflog and the newest chat inside it.
    expect(worktreeActivity({ commitAt: NOW - 20 * DAY, reflogAt: NOW - 15 * DAY, lastChatAt: NOW - 30 * DAY })).toBe(NOW - 15 * DAY)
    expect(worktreeActivity({ commitAt: NOW - 20 * DAY, reflogAt: null, lastChatAt: NOW - 2 * DAY })).toBe(NOW - 2 * DAY)
    expect(worktreeActivity({ commitAt: NOW - 3 * DAY, reflogAt: NOW - 9 * DAY, lastChatAt: null })).toBe(NOW - 3 * DAY)
    // Nothing known (folder gone, no chat): as old as it gets.
    expect(worktreeActivity({ commitAt: null, reflogAt: null, lastChatAt: null })).toBe(0)
    // A recent chat keeps an otherwise old worktree out of the selection.
    const recentChat = worktreeActivity({ commitAt: NOW - 20 * DAY, reflogAt: NOW - 20 * DAY, lastChatAt: NOW - 1 * DAY })
    expect(isOld(recentChat, NOW, 7)).toBe(false)
    const allOld = worktreeActivity({ commitAt: NOW - 20 * DAY, reflogAt: NOW - 8 * DAY, lastChatAt: NOW - 10 * DAY })
    expect(isOld(allOld, NOW, 7)).toBe(true)
    expect(isOld(allOld, NOW, 30)).toBe(false)
  })
})

describe('which chats go to the Trash', () => {
  it('old chats are selected', () => {
    const list = [
      chat({ sessionId: 'old', cwd: '/a', lastAt: NOW - 10 * DAY }),
      chat({ sessionId: 'other-project', cwd: '/b/src', lastAt: NOW - 8 * DAY }),
      chat({ sessionId: 'recent', cwd: '/a', lastAt: NOW - 2 * DAY }),
      chat({ sessionId: 'edge', cwd: '/a', lastAt: NOW - 7 * DAY })
    ]
    expect(ids(chatsToTrash(list, { now: NOW, days: 7, keptPaths: [] }))).toEqual(['old', 'other-project'])
    expect(ids(chatsToTrash(list, { now: NOW, days: 30, keptPaths: [] }))).toEqual([])
    expect(ids(chatsToTrash(list, { now: NOW, days: 1, keptPaths: [] }))).toEqual(['old', 'other-project', 'recent', 'edge'])
  })

  it('spares pinned chats', () => {
    const list = [chat({ sessionId: 'pinned', pinned: true }), chat({ sessionId: 'loose' })]
    expect(ids(chatsToTrash(list, { now: NOW, days: 7, keptPaths: [] }))).toEqual(['loose'])
  })

  it('spares chats with an open tab', () => {
    const list = [chat({ sessionId: 'tab', open: true }), chat({ sessionId: 'loose' })]
    expect(ids(chatsToTrash(list, { now: NOW, days: 7, keptPaths: [] }))).toEqual(['loose'])
  })

  it('spares waiting and unread chats', () => {
    const list = [chat({ sessionId: 'waiting', pending: 'waiting' }), chat({ sessionId: 'unread', pending: 'unread' }), chat({ sessionId: 'loose', pending: null })]
    expect(ids(chatsToTrash(list, { now: NOW, days: 7, keptPaths: [] }))).toEqual(['loose'])
  })

  it('spares chats of skipped worktrees', () => {
    const list = [
      chat({ sessionId: 'kept-root', cwd: '/wt/a' }),
      chat({ sessionId: 'kept-sub', cwd: '/wt/a/src' }),
      chat({ sessionId: 'sibling', cwd: '/wt/ab' }),
      chat({ sessionId: 'main', cwd: '/repo/src' }),
      // A worktree nested inside the main checkout (L-006).
      chat({ sessionId: 'nested-kept', cwd: '/repo/.wt/x/lib' }),
      // A worktree nested inside a kept one belongs to the inner worktree, which is not kept.
      chat({ sessionId: 'inner', cwd: '/wt/a/inner/src' })
    ]
    const out = chatsToTrash(list, {
      now: NOW,
      days: 7,
      keptPaths: ['/wt/a', '/repo/.wt/x'],
      roots: ['/repo', '/repo/.wt/x', '/wt/a', '/wt/ab', '/wt/a/inner']
    })
    expect(ids(out)).toEqual(['sibling', 'main', 'inner'])
    // Without the list of roots the kept prefix wins for anything under it.
    expect(ids(chatsToTrash(list, { now: NOW, days: 7, keptPaths: ['/wt/a', '/repo/.wt/x'] }))).toEqual(['sibling', 'main'])
  })

  it('maps a path to its deepest worktree', () => {
    expect(worktreeOf('/repo/.wt/x/lib', ['/repo', '/repo/.wt/x'])).toBe('/repo/.wt/x')
    expect(worktreeOf('/repo/src', ['/repo/.wt/x', '/repo'])).toBe('/repo')
    expect(worktreeOf('/repo', ['/repo'])).toBe('/repo')
    expect(worktreeOf('/repository', ['/repo'])).toBeNull()
  })
})

describe('which worktrees go', () => {
  it('removes a merged, clean, idle, unlocked worktree with a branch', () => {
    expect(worktreeVerdict(facts())).toBe('remove')
  })

  it('main worktree is never removed', () => {
    expect(worktreeVerdict(facts({ isMain: true }))).toBe('never')
    expect(worktreeVerdict(facts({ isMain: true, dirty: true, merged: false }))).toBe('never')
  })

  it('dirty worktree is kept', () => {
    expect(worktreeVerdict(facts({ dirty: true }))).toEqual({ skip: 'Alterações sem commit' })
    // Unsaved work wins over the other reasons, so it always gets the notice.
    expect(worktreeVerdict(facts({ dirty: true, merged: false, busy: true, locked: true, branch: null }))).toEqual({ skip: 'Alterações sem commit' })
  })

  it('unmerged worktree is kept', () => {
    expect(worktreeVerdict(facts({ merged: false }))).toEqual({ skip: 'Commits fora da main' })
    expect(worktreeVerdict(facts({ merged: false, busy: true, locked: true }))).toEqual({ skip: 'Commits fora da main' })
  })

  it('worktree on the main branch is kept', () => {
    expect(worktreeVerdict(facts({ isMainBranch: true }))).toEqual({ skip: 'Branch principal' })
    expect(isUnsavedWork('Branch principal')).toBe(false)
    expect(worktreeVerdict(facts({ isMainBranch: true, dirty: true }))).toEqual({ skip: 'Alterações sem commit' })
    expect(worktreeVerdict(facts({ isMainBranch: true, nested: true, busy: true, locked: true }))).toEqual({ skip: 'Branch principal' })
  })

  it('worktree containing another worktree is kept', () => {
    const roots = ['/repo', '/wt/outer', '/wt/outer/nested', '/wt/outerx', '/wt/solo']
    expect(containsOtherWorktree('/wt/outer', roots)).toBe(true)
    // A sibling sharing the prefix, itself, or a root above it does not count.
    expect(containsOtherWorktree('/wt/outerx', roots)).toBe(false)
    expect(containsOtherWorktree('/wt/solo', roots)).toBe(false)
    expect(containsOtherWorktree('/wt/outer/nested', roots)).toBe(false)
    // Each project's repo path counts too, even when no worktree list has it.
    expect(containsOtherWorktree('/wt/solo', ['/wt/solo/vendored-repo'])).toBe(true)
    expect(worktreeVerdict(facts({ nested: true }))).toEqual({ skip: 'Contém outra worktree' })
    expect(isUnsavedWork('Contém outra worktree')).toBe(false)
    // Unsaved work still wins, so its notice is raised.
    expect(worktreeVerdict(facts({ nested: true, dirty: true }))).toEqual({ skip: 'Alterações sem commit' })
    expect(worktreeVerdict(facts({ nested: true, merged: false }))).toEqual({ skip: 'Commits fora da main' })
    expect(worktreeVerdict(facts({ nested: true, busy: true, locked: true }))).toEqual({ skip: 'Contém outra worktree' })
  })

  it('busy locked and detached worktrees are kept', () => {
    expect(worktreeVerdict(facts({ busy: true }))).toEqual({ skip: 'Terminal aberto' })
    expect(worktreeVerdict(facts({ locked: true }))).toEqual({ skip: 'Travada' })
    expect(worktreeVerdict(facts({ branch: null }))).toEqual({ skip: 'Sem branch' })
    // A detached HEAD has no branch to compare with main.
    expect(worktreeVerdict(facts({ branch: null, merged: false }))).toEqual({ skip: 'Sem branch' })
    expect(worktreeVerdict(facts({ busy: true, locked: true }))).toEqual({ skip: 'Terminal aberto' })
  })
})

describe('what stayed', () => {
  it('unsaved work notice', () => {
    expect(isUnsavedWork('Alterações sem commit')).toBe(true)
    expect(isUnsavedWork('Commits fora da main')).toBe(true)
    expect(isUnsavedWork('Terminal aberto')).toBe(false)
    expect(isUnsavedWork('Travada')).toBe(false)
    expect(isUnsavedWork('Sem branch')).toBe(false)
    const n = skippedNotice('Login novo', 'Alterações sem commit')
    expect(n.title).toBe('Login novo: trabalho não salvo')
    expect(n.body).toContain('Alterações sem commit')
    expect(skippedNotice('x', 'Commits fora da main').body).toContain('Commits fora da main')
  })

  it('open target is the latest chat', () => {
    expect(chatTarget({ sessionId: 's9' }, '/wt/a')).toEqual({ kind: 'chat', sessionId: 's9' })
  })

  it('open target without chat is the worktree', () => {
    expect(chatTarget(null, '/wt/a')).toEqual({ kind: 'worktree', path: '/wt/a' })
  })

  it('nothing to clean', () => {
    expect(canClean(preview())).toBe(false)
    const skipped = [{ projectId: 'p', projectName: 'demo', path: '/wt/a', title: 'a', branch: 'a', reason: 'Travada' as const, latestChat: null }]
    expect(canClean(preview({ skipped }))).toBe(false)
    expect(canClean(preview({ chats: [{ sessionId: 's', title: 't', worktreePath: '/repo' }] }))).toBe(true)
    expect(canClean(preview({ remove: [{ projectId: 'p', projectName: 'demo', path: '/wt/b', title: 'b', branch: 'b' }] }))).toBe(true)
  })
})

describe('cleanup dialog', () => {
  const removal = { projectId: 'p', projectName: 'demo', path: '/wt/b', title: 'b', branch: 'b' }

  it('limpar is blocked while invalid, loading or empty', () => {
    const full = preview({ remove: [removal] })
    expect(cleanBlocked({ valid: true, loading: false, preview: full })).toBe(false)
    expect(cleanBlocked({ valid: false, loading: false, preview: full })).toBe(true)
    expect(cleanBlocked({ valid: true, loading: true, preview: full })).toBe(true)
    expect(cleanBlocked({ valid: true, loading: false, preview: null })).toBe(true)
    expect(cleanBlocked({ valid: true, loading: false, preview: preview() })).toBe(true)
  })

  it('pending chats sent to the cleanup', () => {
    const st = (sessionId: string, state: 'waiting' | 'idle' | 'running', lastEvent = 'Stop', at = 100) => ({ sessionId, cwd: '/repo', state, lastEvent, lastTool: null, at, wait: null, background: [] })
    const live = { a: st('a', 'waiting'), b: st('b', 'idle'), c: st('c', 'idle'), d: st('d', 'running'), e: st('e', 'idle', 'SessionStart') }
    // b finished after it was last seen (unread); c was seen after it finished.
    expect(pendingSessions(live, { c: 200 })).toEqual({ a: 'waiting', b: 'unread' })
    expect(pendingSessions({}, {})).toEqual({})
  })

  it('open tab sessions sent to the cleanup', () => {
    const tab = (ptyId: string, sessionId: string | null) => ({ ptyId, cwd: '/repo', mode: 'claude', sessionId, title: ptyId })
    // An exited tab keeps its session id; a shell tab has none; two tabs of one chat count once.
    expect(openTabSessions([tab('p1', 's1'), tab('p2', null), tab('p3', 's2'), tab('p4', 's1')])).toEqual(['s1', 's2'])
    expect(openTabSessions([])).toEqual([])
  })
})

describe('notices of what stayed', () => {
  const skip = (path: string, reason: 'Alterações sem commit' | 'Commits fora da main' | 'Terminal aberto' | 'Travada' | 'Sem branch', latestChat: { sessionId: string } | null) => ({
    projectId: 'p',
    projectName: 'demo',
    path,
    title: path.split('/').pop()!,
    branch: 'b',
    reason,
    latestChat
  })

  it('unsaved work notice items', () => {
    const list = cleanupNotices(
      [
        skip('/wt/a', 'Alterações sem commit', { sessionId: 's1' }),
        skip('/wt/b', 'Terminal aberto', { sessionId: 's2' }),
        skip('/wt/c', 'Commits fora da main', null),
        skip('/wt/d', 'Travada', null),
        skip('/wt/e', 'Sem branch', null)
      ],
      500
    )
    expect(list).toEqual([
      { id: 'cleanup-500-0', sessionId: 's1', cwd: '/wt/a', kind: 'attention', title: 'a: trabalho não salvo', body: 'Alterações sem commit. A limpeza não apagou esta worktree.', at: 500, read: false },
      { id: 'cleanup-500-1', sessionId: '', cwd: '/wt/c', kind: 'attention', title: 'c: trabalho não salvo', body: 'Commits fora da main. A limpeza não apagou esta worktree.', at: 500, read: false }
    ])
    expect(cleanupNotices([], 1)).toEqual([])
  })

  it('open target of a notice', () => {
    // A chat behind it: that chat.
    expect(openTargetOf({ sessionId: 's1', cwd: '/wt/a' })).toEqual({ kind: 'chat', sessionId: 's1' })
    // A cleanup notice of a worktree with no chat: the worktree.
    expect(openTargetOf({ sessionId: '', cwd: '/wt/c' })).toEqual({ kind: 'worktree', path: '/wt/c' })
    // The Preferências test toast: nothing to open, no button.
    expect(openTargetOf({ sessionId: '', cwd: '' })).toBeNull()
  })

  it('a notice without a chat is read on its own', () => {
    const item = (id: string, sessionId: string, read = false) => ({ id, sessionId, cwd: '/wt', kind: 'attention' as const, title: 't', body: 'b', at: 1, read })
    const list = [item('x', ''), item('y', ''), item('z', 's1', true)]
    expect(readInboxItem(list, 'x').map((i) => i.read)).toEqual([true, false, true])
    expect(readInboxItem(list, 'nope')).toEqual(list)
  })
})

describe('cleanup notice chip', () => {
  it('cleanup notice has no waiting chip', () => {
    const [notice] = cleanupNotices([{ projectId: 'p', projectName: 'repo', path: '/r/wt-b', title: 'wt-b', branch: 'wt-b', reason: 'Alterações sem commit', latestChat: null }], 1)
    expect(noticeChip(notice)).toBeNull()
    expect(noticeChip({ id: '6f1c2e9a-attention' })).toBe('Aguardando você')
  })
})
