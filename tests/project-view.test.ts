import { describe, expect, it } from 'vitest'
import { IN_FLIGHT_TITLE, NEW_CHAT_AT } from '../src/shared/chats'
import { DEFAULT_PREFERENCES, withDefaults, withProjectLayout } from '../src/shared/preferences'
import { type PrincipalInfo, principalRows } from '../src/shared/principalBranch'
import {
  DEFAULT_FILTERS,
  type ProjectChat,
  activeProjectId,
  chatGroups,
  emptyState,
  filterChats,
  pageOf,
  projectChats,
  projectHidden,
  projectSignals,
  projectStats,
  statsLine,
  viewAfterProjectRemoved,
  viewAfterRemoval,
  worktreeChips
} from '../src/shared/projectView'
import type { LiveState, LiveStatus, Worktree } from '../src/shared/types'

const ROOT = '/r'
const NESTED = '/r/.claude/worktrees/x'
const OTHER = '/w/feat'
const WORKTREES = [ROOT, NESTED, OTHER]

const live = (sessionId: string, state: LiveState, o: Partial<LiveStatus> = {}): LiveStatus => ({
  sessionId,
  cwd: ROOT,
  state,
  lastEvent: state === 'idle' ? 'Stop' : 'PreToolUse',
  lastTool: null,
  at: 100,
  wait: null,
  background: [],
  ...o
})
const session = (id: string, o: Partial<{ title: string; lastAt: number; pinnedAt: number | null; cwd: string; messageCount: number }> = {}) => ({
  id,
  title: `t-${id}`,
  lastAt: 10,
  pinnedAt: null,
  cwd: ROOT,
  messageCount: 4,
  ...o
})
const chat = (o: Partial<ProjectChat> = {}): ProjectChat => ({
  sessionId: 's',
  title: 't',
  lastAt: 50,
  ptyId: null,
  pinned: false,
  indexed: true,
  pending: null,
  owner: ROOT,
  messageCount: 1,
  flight: false,
  running: false,
  inProgress: false,
  ...o
})

describe('project chat list', () => {
  it('project chats include index, open tabs and unindexed live chats', () => {
    const list = projectChats({
      sessions: [session('a', { lastAt: 10 }), session('b', { cwd: OTHER, lastAt: 20 })],
      // A tab without a transcript or a live event yet belongs to the worktree it runs in.
      open: [{ sessionId: 'fresh', ptyId: 'p1', cwd: OTHER }],
      live: {
        // In flight, not in the index yet: listed with the in-flight title.
        ghost: live('ghost', 'running', { cwd: NESTED, at: 30 }),
        // Live elsewhere: not this project.
        away: live('away', 'running', { cwd: '/elsewhere' }),
        // Idle, seen, not indexed: nothing to show.
        quiet: live('quiet', 'idle', { at: 5 })
      },
      seen: { quiet: 10 },
      worktrees: WORKTREES
    })
    const byId = Object.fromEntries(list.map((c) => [c.sessionId, c]))
    expect(Object.keys(byId).sort()).toEqual(['a', 'b', 'fresh', 'ghost'])
    expect(byId.a).toMatchObject({ title: 't-a', owner: ROOT, indexed: true, messageCount: 4, inProgress: false })
    expect(byId.b).toMatchObject({ owner: OTHER, indexed: true })
    expect(byId.fresh).toMatchObject({ owner: OTHER, indexed: false, inProgress: true })
    expect(byId.ghost).toMatchObject({ title: IN_FLIGHT_TITLE, owner: NESTED, indexed: false, running: true, inProgress: true, messageCount: null })
  })

  it('open tab without transcript is in progress as Nova conversa', () => {
    const [c] = projectChats({ sessions: [], open: [{ sessionId: 'fresh', ptyId: 'p1', cwd: ROOT }], live: {}, seen: {}, worktrees: WORKTREES })
    expect(c).toMatchObject({ sessionId: 'fresh', title: 'Nova conversa', ptyId: 'p1', lastAt: NEW_CHAT_AT, indexed: false, inProgress: true })
    // An open tab of an indexed chat keeps its title and time and is in progress.
    const [d] = projectChats({ sessions: [session('a')], open: [{ sessionId: 'a', ptyId: 'p2', cwd: ROOT }], live: {}, seen: {}, worktrees: WORKTREES })
    expect(d).toMatchObject({ sessionId: 'a', title: 't-a', ptyId: 'p2', lastAt: 10, indexed: true, inProgress: true })
  })

  it('nested worktree owns its chats', () => {
    const [c] = projectChats({ sessions: [session('n', { cwd: `${NESTED}/src` })], open: [], live: {}, seen: {}, worktrees: WORKTREES })
    expect(c.owner).toBe(NESTED)
  })

  it('live flags: waiting, unread, running and background-only', () => {
    const list = projectChats({
      sessions: [session('w'), session('u'), session('r'), session('bg'), session('idle')],
      open: [],
      live: {
        w: live('w', 'waiting'),
        u: live('u', 'idle', { at: 200 }),
        r: live('r', 'running'),
        bg: live('bg', 'idle', { background: ['agent-1'], at: 50 }),
        idle: live('idle', 'idle', { at: 50 })
      },
      seen: { u: 100, bg: 60, idle: 60 },
      worktrees: WORKTREES
    })
    const f = Object.fromEntries(list.map((c) => [c.sessionId, [c.pending, c.running, c.inProgress]]))
    expect(f).toEqual({
      w: ['waiting', false, true],
      u: ['unread', false, true],
      r: [null, true, true],
      bg: [null, true, true],
      idle: [null, false, false]
    })
  })
})

describe('project chat groups', () => {
  // 2026-11-29 15:00 local time.
  const now = new Date(2026, 10, 29, 15, 0).getTime()
  const at = (d: number, h = 12): number => new Date(2026, 10, d, h, 0).getTime()

  it('groups in progress first then by calendar day', () => {
    const list = [
      chat({ sessionId: 'old', lastAt: at(1) }),
      chat({ sessionId: 'week', lastAt: at(23, 1) }),
      chat({ sessionId: 'tooOld', lastAt: at(22, 23) }),
      chat({ sessionId: 'yest', lastAt: at(28, 23) }),
      chat({ sessionId: 'yestMidnight', lastAt: at(28, 0) }),
      chat({ sessionId: 'weekMidnight', lastAt: at(23, 0) }),
      chat({ sessionId: 'today', lastAt: at(29, 0) }),
      chat({ sessionId: 'today2', lastAt: at(29, 14) }),
      chat({ sessionId: 'pinned', lastAt: at(29, 1), pinned: true }),
      chat({ sessionId: 'run', lastAt: at(2), inProgress: true, running: true }),
      chat({ sessionId: 'wait', lastAt: at(1), inProgress: true, pending: 'waiting' })
    ]
    const groups = chatGroups(list, now)
    expect(groups.map((g) => [g.key, g.label, g.chats.map((c) => c.sessionId)])).toEqual([
      ['progress', 'Em andamento', ['wait', 'run']],
      ['today', 'Hoje', ['pinned', 'today2', 'today']],
      ['yesterday', 'Ontem', ['yest', 'yestMidnight']],
      ['week', 'Últimos 7 dias', ['week', 'weekMidnight']],
      ['older', 'Anteriores', ['tooOld', 'old']]
    ])
    // Empty groups are left out.
    expect(chatGroups([chat({ lastAt: at(29) })], now).map((g) => g.key)).toEqual(['today'])
    expect(chatGroups([], now)).toEqual([])
  })

  it('pages 60 chats and counts the rest', () => {
    const many = Array.from({ length: 130 }, (_, i) => chat({ sessionId: `c${i}`, lastAt: 1000 - i, inProgress: i < 10 }))
    const groups = chatGroups(many, now)
    const p = pageOf(groups, 60)
    expect(p.shown).toBe(60)
    expect(p.rest).toBe(70)
    expect(p.groups.map((g) => [g.key, g.chats.length])).toEqual([
      ['progress', 10],
      ['older', 50]
    ])
    const more = pageOf(groups, 120)
    expect([more.shown, more.rest]).toEqual([120, 10])
    const all = pageOf(groups, 180)
    expect([all.shown, all.rest]).toEqual([130, 0])
    // A cut that ends exactly at a group boundary does not keep an empty group.
    expect(pageOf(groups, 10).groups.map((g) => g.key)).toEqual(['progress'])
  })
})

describe('project chat filters', () => {
  const list = [
    chat({ sessionId: 'run', owner: ROOT, inProgress: true, running: true, title: 'Corrigir frete' }),
    chat({ sessionId: 'wait', owner: OTHER, inProgress: true, pending: 'waiting', title: 'Checkout' }),
    chat({ sessionId: 'unread', owner: NESTED, inProgress: true, pending: 'unread', title: 'Relatório' }),
    chat({ sessionId: 'pin', owner: OTHER, pinned: true, title: 'Ação de FRETE grátis' }),
    chat({ sessionId: 'tab', owner: ROOT, inProgress: true, ptyId: 'p', title: 'Nova conversa' }),
    chat({ sessionId: 'past', owner: NESTED, title: 'Migração' })
  ]
  const ids = (f: Partial<typeof DEFAULT_FILTERS>): string[] => filterChats(list, { ...DEFAULT_FILTERS, ...f }).map((c) => c.sessionId)

  it('owner filter keeps only chats of that worktree', () => {
    expect(ids({ owner: ROOT })).toEqual(['run', 'tab'])
    // The nested worktree's chats count for it, not for the root that holds its folder.
    expect(ids({ owner: NESTED })).toEqual(['unread', 'past'])
    expect(ids({ owner: null })).toEqual(['run', 'wait', 'unread', 'pin', 'tab', 'past'])
  })

  it('status filters', () => {
    expect(ids({ status: 'all' })).toEqual(['run', 'wait', 'unread', 'pin', 'tab', 'past'])
    expect(ids({ status: 'active' })).toEqual(['run', 'wait', 'unread', 'tab'])
    expect(ids({ status: 'pending' })).toEqual(['wait', 'unread'])
    expect(ids({ status: 'pinned' })).toEqual(['pin'])
  })

  it('search ignores case, accents and edge spaces', () => {
    expect(ids({ query: 'frete' })).toEqual(['run', 'pin'])
    expect(ids({ query: '  FRETE ' })).toEqual(['run', 'pin'])
    expect(ids({ query: 'relatorio' })).toEqual(['unread'])
    expect(ids({ query: 'acao de' })).toEqual(['pin'])
    // "Migração" folds to "migracao", which holds "acao".
    expect(ids({ query: 'acao' })).toEqual(['pin', 'past'])
    expect(ids({ query: 'migraç' })).toEqual(['past'])
    expect(ids({ query: '   ' })).toEqual(['run', 'wait', 'unread', 'pin', 'tab', 'past'])
    expect(ids({ query: 'nada disso' })).toEqual([])
  })

  it('filters combine', () => {
    expect(ids({ owner: OTHER, status: 'pinned', query: 'frete' })).toEqual(['pin'])
    expect(ids({ owner: ROOT, status: 'pinned', query: 'frete' })).toEqual([])
    expect(ids({ owner: ROOT, status: 'active', query: 'frete' })).toEqual(['run'])
    expect(ids({ status: 'pending', query: 'check' })).toEqual(['wait'])
  })

  it('empty states and clearing filters', () => {
    expect(emptyState(0, 0)).toBe('none')
    expect(emptyState(6, 0)).toBe('filtered')
    expect(emptyState(6, 2)).toBe(null)
    // "Limpar filtros" goes back to every worktree, every status, no search: the whole list.
    expect(DEFAULT_FILTERS).toEqual({ owner: null, status: 'all', query: '' })
    expect(filterChats(list, DEFAULT_FILTERS)).toHaveLength(list.length)
  })
})

const wt = (path: string, o: Partial<Worktree> = {}): Worktree => ({
  path,
  projectId: 'p1',
  branch: path === ROOT ? 'main' : path.split('/').pop()!,
  head: 'abc1234',
  title: path,
  isMain: path === ROOT,
  locked: false,
  createdAt: 0,
  ephemeral: false,
  ...o
})

describe('project chips and stats', () => {
  const list = [wt(ROOT), wt(NESTED), wt(OTHER)]
  const info = (branch: string | null, exists = true): PrincipalInfo => ({ branch, chosen: null, detected: branch, exists })

  it('chips follow principal order with counts', () => {
    const chats = [chat({ owner: ROOT }), chat({ owner: OTHER }), chat({ owner: OTHER }), chat({ owner: null })]
    // Principal "feat" first, then the root folder, then the rest.
    const chips = worktreeChips(principalRows(list, info('feat')), chats)
    expect(chips.map((c) => (c.kind === 'all' ? ['all', c.count] : c.kind === 'worktree' ? [c.wt.path, c.count, c.principal] : ['missing']))).toEqual([
      ['all', 4],
      [OTHER, 2, true],
      [ROOT, 1, false],
      [NESTED, 0, false]
    ])
  })

  it('chip dot is wait over run over none', () => {
    const chats = [
      chat({ owner: ROOT, flight: true, running: true }),
      chat({ owner: ROOT, flight: true, pending: 'waiting' }),
      chat({ owner: OTHER, flight: true, pending: 'unread' }),
      chat({ owner: NESTED, inProgress: true, ptyId: 'p' })
    ]
    const dots = Object.fromEntries(worktreeChips(principalRows(list, info(null)), chats).flatMap((c) => (c.kind === 'worktree' ? [[c.wt.path, c.dot]] : [])))
    // An open idle tab is not in flight: no dot.
    expect(dots).toEqual({ [ROOT]: 'wait', [OTHER]: 'run', [NESTED]: null })
  })

  it('missing principal becomes a checkout chip', () => {
    const chips = worktreeChips(principalRows(list, info('release', true)), [])
    expect(chips[1]).toEqual({ kind: 'missing', branch: 'release', exists: true })
    expect(worktreeChips(principalRows(list, info('gone', false)), [])[1]).toEqual({ kind: 'missing', branch: 'gone', exists: false })
  })

  it('stats line', () => {
    const chats = [
      chat({ running: true }),
      chat({ running: true }),
      chat({ pending: 'waiting' }),
      chat({ pending: 'unread' }),
      chat({})
    ]
    expect(projectStats(chats, 3)).toEqual({ chats: 5, worktrees: 3, running: 2, waiting: 1 })
    expect(statsLine(projectStats(chats, 3))).toBe('5 chats · 3 worktrees · 2 rodando · 1 aguardando você')
    expect(statsLine({ chats: 1, worktrees: 1, running: 0, waiting: 0 })).toBe('1 chat · 1 worktree')
    expect(statsLine({ chats: 0, worktrees: 2, running: 0, waiting: 3 })).toBe('0 chats · 2 worktrees · 3 aguardando você')
  })
})

describe('sidebar project row', () => {
  const paths = [ROOT, OTHER]

  it('project signals count pending and running', () => {
    const s = projectSignals(
      {
        w: live('w', 'waiting'),
        u: live('u', 'idle', { at: 200, cwd: OTHER }),
        r: live('r', 'running', { cwd: `${ROOT}/src` }),
        bg: live('bg', 'idle', { background: ['a'], at: 50 }),
        // Background work left, but its turn ended unseen: pending, not running.
        bgUnread: live('bgUnread', 'idle', { background: ['b'], at: 300, cwd: OTHER }),
        seenIdle: live('seenIdle', 'idle', { at: 50 }),
        away: live('away', 'running', { cwd: '/elsewhere' })
      },
      { u: 100, bg: 60, bgUnread: 100, seenIdle: 60 },
      paths
    )
    expect(s).toEqual({ pending: 3, waiting: 1, running: 2 })
    expect(projectSignals({}, {}, paths)).toEqual({ pending: 0, waiting: 0, running: 0 })
  })

  it('running-only hides idle projects but keeps the active one', () => {
    const base = { live: {}, seen: {}, paths, worktrees: WORKTREES, active: false }
    expect(projectHidden({ ...base, runningOnly: false })).toBe(false)
    expect(projectHidden({ ...base, runningOnly: true })).toBe(true)
    expect(projectHidden({ ...base, runningOnly: true, active: true })).toBe(false)
    expect(projectHidden({ ...base, runningOnly: true, live: { r: live('r', 'running', { cwd: OTHER }) } })).toBe(false)
  })

  it('active project from the view', () => {
    const worktrees = { p1: [wt(ROOT), wt(OTHER)], p2: [wt('/z', { projectId: 'p2' })] }
    expect(activeProjectId({ kind: 'project', id: 'p2' }, worktrees)).toBe('p2')
    expect(activeProjectId({ kind: 'worktree', path: OTHER }, worktrees)).toBe('p1')
    expect(activeProjectId({ kind: 'worktree', path: '/unknown' }, worktrees)).toBe(null)
    expect(activeProjectId({ kind: 'overview' }, worktrees)).toBe(null)
    expect(activeProjectId({ kind: 'marketplace' }, worktrees)).toBe(null)
  })
})

describe('project view navigation', () => {
  const worktrees = { p1: [wt(ROOT), wt(OTHER)] }

  it('removed worktree goes to its project view', () => {
    expect(viewAfterRemoval({ kind: 'worktree', path: OTHER }, [OTHER], worktrees)).toEqual({ kind: 'project', id: 'p1' })
    // A folder inside the removed one goes too.
    expect(viewAfterRemoval({ kind: 'worktree', path: `${OTHER}/sub` }, [OTHER], { p1: [wt(`${OTHER}/sub`)] })).toEqual({ kind: 'project', id: 'p1' })
    // Another worktree on screen stays.
    const view = { kind: 'worktree', path: ROOT }
    expect(viewAfterRemoval(view, [OTHER], worktrees)).toBe(view)
    // Unknown worktree: the overview.
    expect(viewAfterRemoval({ kind: 'worktree', path: '/gone' }, ['/gone'], worktrees)).toEqual({ kind: 'overview' })
  })

  it('removed project goes to overview', () => {
    expect(viewAfterProjectRemoved({ kind: 'project', id: 'p9' }, ['p1', 'p2'])).toEqual({ kind: 'overview' })
    const kept = { kind: 'project', id: 'p1' }
    expect(viewAfterProjectRemoved(kept, ['p1'])).toBe(kept)
    const other = { kind: 'settings' }
    expect(viewAfterProjectRemoved(other, [])).toBe(other)
  })
})

describe('project layout preference', () => {
  it('layout preference defaults to grid and keeps list', () => {
    expect(DEFAULT_PREFERENCES.projectLayout).toBe('grid')
    // Older profiles without the field, or with junk in it, open as grid.
    const { projectLayout: _, ...older } = DEFAULT_PREFERENCES
    expect(withDefaults(older).projectLayout).toBe('grid')
    expect(withDefaults({ ...DEFAULT_PREFERENCES, projectLayout: 'mosaic' as never }).projectLayout).toBe('grid')
    // The saved choice survives the round trip, and switching keeps the rest.
    const list = withProjectLayout(DEFAULT_PREFERENCES, 'list')
    expect(withDefaults(JSON.parse(JSON.stringify(list))).projectLayout).toBe('list')
    expect({ ...list, projectLayout: 'grid' }).toEqual(DEFAULT_PREFERENCES)
  })
})
