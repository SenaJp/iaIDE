import { describe, expect, it } from 'vitest'
import { type ChatEntry, NEW_CHAT_AT, chatCard, chatEntries } from '../src/shared/chats'
import type { LiveState, LiveStatus } from '../src/shared/types'

const live = (sessionId: string, state: LiveState, o: Partial<LiveStatus> = {}): LiveStatus => ({
  sessionId,
  cwd: '/r',
  state,
  lastEvent: state === 'idle' ? 'Stop' : 'PreToolUse',
  lastTool: null,
  at: 100,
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
