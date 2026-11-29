import { describe, expect, it } from 'vitest'
import { type ChatEntry, IN_FLIGHT_TITLE, NEW_CHAT_AT, chatCard, chatEntries, filterHides, inFlight, pathInFlight, runningFilterLabel } from '../src/shared/chats'
import { DEFAULT_PREFERENCES, toggleRunningOnly, withDefaults } from '../src/shared/preferences'
import type { LiveState, LiveStatus } from '../src/shared/types'

const live = (sessionId: string, state: LiveState, o: Partial<LiveStatus> = {}): LiveStatus => ({
  sessionId,
  cwd: '/r',
  state,
  lastEvent: state === 'idle' ? 'Stop' : 'PreToolUse',
  lastTool: null,
  at: 100,
  wait: null,
  background: [],
  ...o
})
const session = (id: string, lastAt: number, pinnedAt: number | null = null): { id: string; title: string; lastAt: number; pinnedAt: number | null } => ({
  id,
  title: `t-${id}`,
  lastAt,
  pinnedAt
})
const entry = (o: Partial<ChatEntry> = {}): ChatEntry => ({ sessionId: 's', title: 't', lastAt: 50, ptyId: null, pinned: false, indexed: true, pending: null, ...o })
const ago = (t: number): string => `ago:${t}`
const card = (c: ChatEntry, st?: LiveStatus, activePty: string | null = null): ReturnType<typeof chatCard> => chatCard(c, st, activePty, ago)

describe('sidebar chat list', () => {
  it('open tab without transcript is listed', () => {
    // A tab whose chat has no prompt yet is not in the sidebar list query: it still shows, as the newest chat.
    const list = chatEntries({ sessions: [session('a', 10)], open: [{ sessionId: 'fresh', ptyId: 'p1' }], live: {}, seen: {}, active: false })
    expect(list.map((c) => [c.sessionId, c.title, c.ptyId, c.indexed, c.lastAt])).toEqual([['fresh', 'Nova conversa', 'p1', false, NEW_CHAT_AT]])
    // Viewing the worktree: past chats listed too, the fresh tab first.
    const viewing = chatEntries({ sessions: [session('a', 10)], open: [{ sessionId: 'fresh', ptyId: 'p1' }], live: {}, seen: {}, active: true })
    expect(viewing.map((c) => c.sessionId)).toEqual(['fresh', 'a'])
    // An open tab of an indexed chat keeps the indexed title and time.
    const opened = chatEntries({ sessions: [session('a', 10)], open: [{ sessionId: 'a', ptyId: 'p2' }], live: {}, seen: {}, active: false })
    expect(opened.map((c) => [c.sessionId, c.title, c.ptyId, c.indexed, c.lastAt])).toEqual([['a', 't-a', 'p2', true, 10]])
  })

  it('orders pending, pinned, then latest interaction', () => {
    const list = chatEntries({
      sessions: [session('old', 10), session('pin', 5, 1), session('wait', 1), session('new', 20)],
      open: [],
      live: { wait: live('wait', 'waiting', { at: 3 }), old: live('old', 'running', { at: 30 }) },
      seen: {},
      active: true
    })
    expect(list.map((c) => c.sessionId)).toEqual(['wait', 'pin', 'old', 'new'])
  })
})

describe('sidebar chat card', () => {
  it('pending status', () => {
    expect(card(entry({ pending: 'waiting' }), live('s', 'waiting'))).toMatchObject({ status: 'Aguardando você', tone: 'wait', edge: 'wait' })
    // Waiting wins over a running state seen at the same time.
    expect(card(entry({ pending: 'waiting', ptyId: 'p' }), live('s', 'running', { lastTool: 'Edit' }))).toMatchObject({ status: 'Aguardando você', tone: 'wait' })
    expect(card(entry({ pending: 'unread', ptyId: 'p' }), live('s', 'idle'))).toMatchObject({ status: 'Nova resposta', tone: 'run', edge: 'unread' })
  })

  it('running status', () => {
    expect(card(entry({ ptyId: 'p' }), live('s', 'running', { lastTool: 'Edit' }))).toMatchObject({ status: 'Rodando · Edit', tone: 'run', edge: 'run' })
    expect(card(entry({ ptyId: 'p' }), live('s', 'running'))).toMatchObject({ status: 'Rodando', tone: 'run', edge: 'run' })
  })

  it('idle and closed status', () => {
    const idle = { status: 'Parado', tone: 'idle', edge: 'idle' }
    expect(card(entry({ ptyId: 'p' }), live('s', 'idle'))).toMatchObject(idle)
    expect(card(entry({ ptyId: 'p' }))).toMatchObject(idle)
    expect(card(entry({ ptyId: 'p' }), live('s', 'exited'))).toMatchObject(idle)
    // No tab, nothing pending: no status.
    const none = { status: null, tone: null, edge: null }
    expect(card(entry())).toMatchObject(none)
    expect(card(entry(), live('s', 'exited'))).toMatchObject(none)
    expect(card(entry(), live('s', 'idle', { lastEvent: 'SessionStart' }))).toMatchObject(none)
  })

  it('card time', () => {
    expect(card(entry({ lastAt: NEW_CHAT_AT, ptyId: 'p', indexed: false })).time).toBe('nova')
    expect(card(entry({ lastAt: 1234 })).time).toBe('ago:1234')
  })

  it('card edge', () => {
    expect(card(entry({ pending: 'waiting' }), live('s', 'waiting')).edge).toBe('wait')
    expect(card(entry({ pending: 'unread' }), live('s', 'idle')).edge).toBe('unread')
    expect(card(entry({ ptyId: 'p' }), live('s', 'running')).edge).toBe('run')
    expect(card(entry({ ptyId: 'p' }), live('s', 'idle')).edge).toBe('idle')
    expect(card(entry()).edge).toBeNull()
  })

  it('active card', () => {
    expect(card(entry({ ptyId: 'p1' }), undefined, 'p1').active).toBe(true)
    expect(card(entry({ ptyId: 'p2' }), undefined, 'p1').active).toBe(false)
    // A chat without a tab is never the active one, even with no active tab.
    expect(card(entry(), undefined, null).active).toBe(false)
  })
})

describe('sidebar running filter', () => {
  const ids = (l: ChatEntry[]): string[] => l.map((c) => c.sessionId)
  // run: running; wait: waiting; new: Stop after it was seen; done: Stop already seen; gone: exited.
  const states = {
    run: live('run', 'running', { at: 40 }),
    wait: live('wait', 'waiting', { at: 30 }),
    new: live('new', 'idle', { at: 50 }),
    done: live('done', 'idle', { at: 20 }),
    gone: live('gone', 'exited', { lastEvent: 'SessionEnd', at: 60 })
  }
  const seen = { new: 10, done: 25 }

  it('running filter label', () => {
    expect(runningFilterLabel(false)).toBe('Mostrar só chats em execução')
    expect(runningFilterLabel(true)).toBe('Mostrar todos os chats')
  })

  it('in flight states', () => {
    expect(inFlight(states.run, undefined)).toBe(true)
    expect(inFlight(states.wait, undefined)).toBe(true)
    expect(inFlight(states.new, seen.new)).toBe(true)
    expect(inFlight(states.new, undefined)).toBe(true)
    expect(inFlight(states.done, seen.done)).toBe(false)
    expect(inFlight(states.gone, undefined)).toBe(false)
    expect(inFlight(undefined, undefined)).toBe(false)
    // Idle without a Stop (e.g. a fresh session) is not a reply to read.
    expect(inFlight(live('fresh', 'idle', { lastEvent: 'SessionStart' }), undefined)).toBe(false)
  })

  // Worktrees listed in the sidebar: /r (main), /r2, and /r/.claude/worktrees/x nested inside the repo.
  const WT = ['/r', '/r2', '/r/.claude/worktrees/x']
  const ro = (path: string, keep: string | null = null): { path: string; worktrees: string[]; keep: string | null } => ({ path, worktrees: WT, keep })

  it('running only keeps in flight chats', () => {
    const sessions = [session('run', 40), session('wait', 30), session('new', 50), session('done', 20), session('gone', 60), session('pin', 5, 1), session('prun', 3, 2), session('old', 1)]
    const open = [{ sessionId: 'done', ptyId: 'p1' }, { sessionId: 'run', ptyId: 'p2' }]
    const withPinned = { ...states, prun: live('prun', 'running', { at: 35 }) }
    for (const active of [true, false]) {
      const list = chatEntries({ sessions, open, live: withPinned, seen, active, runningOnly: ro('/r') })
      // Waiting, unread, pinned, then by last interaction; a pinned chat in flight stays, idle pinned, open-but-idle, exited and old chats are dropped.
      expect(ids(list)).toEqual(['wait', 'new', 'prun', 'run'])
      expect(list.find((c) => c.sessionId === 'run')?.ptyId).toBe('p2')
    }
  })

  it('running only adds live chats missing from the query', () => {
    const extra = { ...states, bg: live('bg', 'running', { cwd: '/r/src', at: 70 }), tab: live('tab', 'running', { at: 80 }), far: live('far', 'running', { cwd: '/r2', at: 90 }) }
    const list = chatEntries({ sessions: [session('run', 40)], open: [{ sessionId: 'tab', ptyId: 'p1' }], live: extra, seen, active: false, runningOnly: ro('/r') })
    expect(ids(list)).toEqual(['wait', 'new', 'tab', 'bg', 'run'])
    expect(list.find((c) => c.sessionId === 'bg')).toMatchObject({ title: IN_FLIGHT_TITLE, indexed: false, ptyId: null, lastAt: 70 })
    // Already an open tab: listed once, with its pty.
    expect(list.filter((c) => c.sessionId === 'tab')).toHaveLength(1)
    expect(list.find((c) => c.sessionId === 'tab')?.ptyId).toBe('p1')
    // From the query: keeps its indexed title.
    expect(list.find((c) => c.sessionId === 'run')?.title).toBe('t-run')
  })

  it('nested worktree owns its chats', () => {
    // `nest` runs in the worktree nested inside /r; the query of /r returns it too (prefix match), as does the live state.
    const lv = { nest: live('nest', 'running', { cwd: '/r/.claude/worktrees/x/src', at: 70 }), run: live('run', 'running', { at: 40 }) }
    const sessions = [session('nest', 70), session('run', 40)]
    expect(ids(chatEntries({ sessions, open: [], live: lv, seen: {}, active: false, runningOnly: ro('/r') }))).toEqual(['run'])
    expect(ids(chatEntries({ sessions: [session('nest', 70)], open: [], live: lv, seen: {}, active: false, runningOnly: ro('/r/.claude/worktrees/x') }))).toEqual(['nest'])
    // Not from the query: also only under its own worktree.
    expect(ids(chatEntries({ sessions: [], open: [], live: lv, seen: {}, active: false, runningOnly: ro('/r') }))).toEqual(['run'])
    expect(ids(chatEntries({ sessions: [], open: [], live: lv, seen: {}, active: false, runningOnly: ro('/r/.claude/worktrees/x') }))).toEqual(['nest'])
    // The main worktree is not kept visible by the nested chat.
    expect(pathInFlight({ nest: lv.nest }, {}, ['/r'], WT)).toBe(false)
    expect(pathInFlight({ nest: lv.nest }, {}, ['/r/.claude/worktrees/x'], WT)).toBe(true)
  })

  it('tab on screen stays listed', () => {
    // `seenTab` was a new reply, seen once its tab was opened; `other` is an idle tab not on screen.
    const lv = { seenTab: live('seenTab', 'idle', { at: 50 }), other: live('other', 'idle', { at: 40 }) }
    const open = [{ sessionId: 'seenTab', ptyId: 'p1' }, { sessionId: 'other', ptyId: 'p2' }]
    const list = chatEntries({ sessions: [session('seenTab', 50), session('other', 40)], open, live: lv, seen: { seenTab: 60, other: 60 }, active: true, runningOnly: ro('/r', 'seenTab') })
    expect(ids(list)).toEqual(['seenTab'])
    expect(list[0].ptyId).toBe('p1')
    // A fresh tab on screen (no transcript, no live state yet) stays too.
    expect(ids(chatEntries({ sessions: [], open: [{ sessionId: 'fresh', ptyId: 'p3' }], live: {}, seen: {}, active: true, runningOnly: ro('/r', 'fresh') }))).toEqual(['fresh'])
    // No tab on screen: nothing kept.
    expect(chatEntries({ sessions: [session('other', 40)], open, live: lv, seen: { seenTab: 60, other: 60 }, active: true, runningOnly: ro('/r') })).toEqual([])
  })

  it('path in flight', () => {
    expect(pathInFlight({ a: live('a', 'running', { cwd: '/r' }) }, {}, ['/r'], WT)).toBe(true)
    expect(pathInFlight({ a: live('a', 'waiting', { cwd: '/r/src' }) }, {}, ['/r'], WT)).toBe(true)
    expect(pathInFlight({ a: live('a', 'running', { cwd: '/r2' }) }, {}, ['/r'], WT)).toBe(false)
    expect(pathInFlight({ a: live('a', 'running', { cwd: '/r2' }) }, {}, ['/r', '/r2'], WT)).toBe(true)
    expect(pathInFlight({ done: states.done, gone: states.gone }, seen, ['/r'], WT)).toBe(false)
    expect(pathInFlight({ new: states.new }, seen, ['/r'], WT)).toBe(true)
    expect(pathInFlight({}, {}, ['/r'], WT)).toBe(false)
    // A chat outside every listed worktree belongs to none.
    expect(pathInFlight({ a: live('a', 'running', { cwd: '/elsewhere' }) }, {}, ['/r'], WT)).toBe(false)
  })

  it('filter hides groups without chats in flight', () => {
    const lv = { run: live('run', 'running', { cwd: '/r/src' }), done: states.done }
    const hides = (runningOnly: boolean, l: Record<string, LiveStatus>, paths: string[], viewing: string | null = null): boolean =>
      filterHides({ runningOnly, live: l, seen, paths, worktrees: WT, viewing })
    // Filter off: nothing hidden, whatever the state.
    expect(hides(false, {}, ['/r'])).toBe(false)
    expect(hides(false, {}, [])).toBe(false)
    // Filter on: a project or worktree is hidden unless one of its paths has a chat in flight.
    expect(hides(true, lv, ['/r'])).toBe(false)
    expect(hides(true, lv, ['/r2', '/r'])).toBe(false)
    expect(hides(true, lv, ['/r2'])).toBe(true)
    expect(hides(true, { done: states.done }, ['/r'])).toBe(true)
    // No worktrees at all: everything is hidden, so the sidebar shows the empty message.
    expect(hides(true, lv, [])).toBe(true)
  })

  it('worktree on screen stays listed', () => {
    const idle = { done: states.done }
    const hides = (paths: string[], viewing: string | null): boolean => filterHides({ runningOnly: true, live: idle, seen, paths, worktrees: WT, viewing })
    // The worktree being viewed and its project stay; others without chats in flight are hidden.
    expect(hides(['/r'], '/r')).toBe(false)
    expect(hides(['/r', '/r2'], '/r2')).toBe(false)
    expect(hides(['/r2'], '/r')).toBe(true)
    expect(hides(['/r'], null)).toBe(true)
    // The empty message is not shown while a worktree is on screen.
    expect(hides(WT, '/r2')).toBe(false)
  })

  it('running filter preference', () => {
    expect(DEFAULT_PREFERENCES.sidebarRunningOnly).toBe(false)
    const { sidebarRunningOnly: _, ...old } = DEFAULT_PREFERENCES
    expect(withDefaults(old).sidebarRunningOnly).toBe(false)
    expect(withDefaults(null).sidebarRunningOnly).toBe(false)
    expect(withDefaults({ sidebarRunningOnly: true }).sidebarRunningOnly).toBe(true)
    // A click on the eye flips the flag both ways and keeps the other preferences.
    const on = toggleRunningOnly(DEFAULT_PREFERENCES)
    expect(on).toEqual({ ...DEFAULT_PREFERENCES, sidebarRunningOnly: true })
    expect(toggleRunningOnly(on)).toEqual(DEFAULT_PREFERENCES)
  })

  it('running filter off keeps the usual list', () => {
    const sessions = [session('run', 40), session('done', 20), session('pin', 5, 1), session('old', 1)]
    const open = [{ sessionId: 'done', ptyId: 'p1' }]
    const extra = { ...states, bg: live('bg', 'running', { at: 70 }) }
    for (const active of [true, false]) {
      const base = chatEntries({ sessions, open, live: extra, seen, active })
      expect(chatEntries({ sessions, open, live: extra, seen, active, runningOnly: undefined })).toEqual(base)
    }
    expect(ids(chatEntries({ sessions, open, live: extra, seen, active: true }))).toEqual(['pin', 'run', 'done', 'old'])
    expect(ids(chatEntries({ sessions, open, live: extra, seen, active: false }))).toEqual(['pin', 'done'])
  })
})

describe('background only', () => {
  // Turn over (Stop already seen) with a subagent still working: the case of a chat left with background work.
  const bg = live('bg', 'idle', { at: 20, background: ['a1'] })
  const seen = { bg: 25 }

  it('BGR-01 counts as in flight for the running-only filter', () => {
    expect(inFlight(bg, seen.bg)).toBe(true)
    expect(inFlight(live('done', 'idle', { at: 20 }), 25)).toBe(false)
    // Gone with the process: never in flight.
    expect(inFlight(live('gone', 'exited', { lastEvent: 'SessionEnd', background: [] }), undefined)).toBe(false)
    expect(filterHides({ runningOnly: true, live: { bg }, seen, paths: ['/r'], worktrees: ['/r'], viewing: null })).toBe(false)
    const list = chatEntries({ sessions: [session('bg', 10), session('old', 5)], open: [], live: { bg }, seen, active: true, runningOnly: { path: '/r', worktrees: ['/r'], keep: null } })
    expect(list.map((c) => c.sessionId)).toEqual(['bg'])
  })

  it('BGR-02 card says how many work in the background, in the running tone', () => {
    expect(card(entry({ sessionId: 'bg', ptyId: 'p' }), bg)).toMatchObject({ status: 'Rodando · 1 em segundo plano', tone: 'run', edge: 'run' })
    // Listed by the filter without an open tab: the status still shows.
    expect(card(entry({ sessionId: 'bg' }), live('bg', 'idle', { background: ['a1', 'b2'] }))).toMatchObject({ status: 'Rodando · 2 em segundo plano', tone: 'run', edge: 'run' })
    expect(card(entry({ sessionId: 'done', ptyId: 'p' }), live('done', 'idle'))).toMatchObject({ status: 'Parado', tone: 'idle', edge: 'idle' })
  })
})
