import { describe, expect, it } from 'vitest'
import { IN_FLIGHT_TITLE, NEW_CHAT_AT } from '../src/shared/chats'
import { DEFAULT_FILTERS, type ProjectChat, chatGroups, emptyState, filterChats, pageOf, projectChats } from '../src/shared/projectView'
import type { LiveState, LiveStatus } from '../src/shared/types'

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
      open: [{ sessionId: 'fresh', ptyId: 'p1' }],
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
    expect(byId.ghost).toMatchObject({ title: IN_FLIGHT_TITLE, owner: NESTED, indexed: false, running: true, inProgress: true, messageCount: null })
  })

  it('open tab without transcript is in progress as Nova conversa', () => {
    const [c] = projectChats({ sessions: [], open: [{ sessionId: 'fresh', ptyId: 'p1' }], live: {}, seen: {}, worktrees: WORKTREES })
    expect(c).toMatchObject({ sessionId: 'fresh', title: 'Nova conversa', ptyId: 'p1', lastAt: NEW_CHAT_AT, indexed: false, inProgress: true })
    // An open tab of an indexed chat keeps its title and time and is in progress.
    const [d] = projectChats({ sessions: [session('a')], open: [{ sessionId: 'a', ptyId: 'p2' }], live: {}, seen: {}, worktrees: WORKTREES })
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
      ['yesterday', 'Ontem', ['yest']],
      ['week', 'Últimos 7 dias', ['week']],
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
