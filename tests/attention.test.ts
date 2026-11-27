import { describe, expect, it } from 'vitest'
import {
  attentionBody,
  attentionKind,
  badgeCount,
  chatBadge,
  chatVisible,
  inboxClick,
  markAllRead,
  pendingOf,
  pendingSummary,
  pushInbox,
  pushToast,
  readInbox,
  readInboxItem,
  routeAttention,
  seenOnLive,
  sortChats,
  toastMs,
  unreadCount,
  viewedSession,
  type AttentionItem,
  type AttentionPrefs,
  type Pending
} from '../src/shared/attention'
import type { LiveState, LiveStatus } from '../src/shared/types'

const T0 = 1_700_000_000_000

const st = (state: LiveState, lastEvent: string, at = T0, cwd = '/repo', sessionId = 's1'): LiveStatus => ({
  sessionId,
  cwd,
  state,
  lastEvent,
  lastTool: null,
  at,
  wait: null,
  background: []
})

const prefs = (p: Partial<AttentionPrefs> = {}): AttentionPrefs => ({
  enabled: true,
  onAttention: true,
  sound: true,
  whenFocused: false,
  dockBounce: true,
  toasts: true,
  center: true,
  appSound: true,
  sounds: { attention: 'preset:chime' },
  ...p
})

const away = { focused: false, viewing: false }
const here = { focused: true, viewing: false }
const viewing = { focused: true, viewing: true }

let n = 0
const item = (p: Partial<AttentionItem> = {}): AttentionItem => ({
  id: `i${++n}`,
  sessionId: 's1',
  cwd: '/repo',
  kind: 'attention',
  title: 'repo',
  body: 'Claude aguarda você',
  at: T0 + n,
  read: false,
  ...p
})

describe('pending state', () => {
  it('waiting state is pending waiting', () => {
    expect(pendingOf(st('waiting', 'Notification'), undefined)).toBe('waiting')
    // Opening the chat does not answer the question: still waiting.
    expect(pendingOf(st('waiting', 'Notification', T0), T0 + 5_000)).toBe('waiting')
  })

  it('stop newer than seen is unread', () => {
    expect(pendingOf(st('idle', 'Stop', T0), undefined)).toBe('unread')
    expect(pendingOf(st('idle', 'Stop', T0), T0 - 1)).toBe('unread')
  })

  it('seen after stop clears unread', () => {
    expect(pendingOf(st('idle', 'Stop', T0), T0)).toBeNull()
    expect(pendingOf(st('idle', 'Stop', T0), T0 + 1)).toBeNull()
    // A new turn that ends after the last view is unread again.
    expect(pendingOf(st('idle', 'Stop', T0 + 10), T0 + 1)).toBe('unread')
  })

  it('running exited and plain idle are not pending', () => {
    expect(pendingOf(st('running', 'PreToolUse'), undefined)).toBeNull()
    expect(pendingOf(st('exited', 'SessionEnd'), undefined)).toBeNull()
    expect(pendingOf(st('exited', 'Stop'), undefined)).toBeNull()
    expect(pendingOf(st('idle', 'SessionStart'), undefined)).toBeNull()
    expect(pendingOf(undefined, undefined)).toBeNull()
  })

  it('summary counts waiting and unread', () => {
    const live = {
      a: st('waiting', 'Notification', T0, '/repo', 'a'),
      b: st('waiting', 'Notification', T0, '/other', 'b'),
      c: st('idle', 'Stop', T0, '/repo', 'c'),
      d: st('idle', 'Stop', T0, '/repo', 'd'),
      e: st('idle', 'Stop', T0, '/repo', 'e'),
      f: st('running', 'PreToolUse', T0, '/repo', 'f')
    }
    // `e` was seen after its Stop.
    expect(pendingSummary(live, { e: T0 + 1 })).toEqual({ waiting: 2, unread: 2 })
    expect(pendingSummary({}, {})).toEqual({ waiting: 0, unread: 0 })
  })

  it('summary filters by worktree paths', () => {
    const live = {
      a: st('waiting', 'Notification', T0, '/repo', 'a'),
      b: st('idle', 'Stop', T0, '/repo/packages/web', 'b'),
      c: st('waiting', 'Notification', T0, '/repo-other', 'c'),
      d: st('idle', 'Stop', T0, '/wt/feature', 'd')
    }
    expect(pendingSummary(live, {}, ['/repo'])).toEqual({ waiting: 1, unread: 1 })
    expect(pendingSummary(live, {}, ['/repo', '/wt/feature'])).toEqual({ waiting: 1, unread: 2 })
    expect(pendingSummary(live, {}, ['/repo-other'])).toEqual({ waiting: 1, unread: 0 })
    expect(pendingSummary(live, {}, [])).toEqual({ waiting: 0, unread: 0 })
  })
})

describe('viewed chat', () => {
  const tabs = [
    { ptyId: 'p1', cwd: '/repo', sessionId: 's1' },
    { ptyId: 'p2', cwd: '/repo', sessionId: 's2' },
    { ptyId: 'p3', cwd: '/other', sessionId: 's3' },
    { ptyId: 'p4', cwd: '/shell', sessionId: null }
  ]
  const wt = (path: string) => ({ kind: 'worktree', path })

  it('viewed chat is the active tab of the open worktree while focused', () => {
    expect(viewedSession(wt('/repo'), { '/repo': 'p1' }, tabs, true)).toBe('s1')
    expect(viewedSession(wt('/repo'), { '/repo': 'p2' }, tabs, true)).toBe('s2')
    // No tab picked: the tab bar shows the last one.
    expect(viewedSession(wt('/repo'), {}, tabs, true)).toBe('s2')
    expect(viewedSession(wt('/repo'), { '/repo': 'p1' }, tabs, false)).toBeNull()
    expect(viewedSession({ kind: 'overview' }, { '/repo': 'p1' }, tabs, true)).toBeNull()
    expect(viewedSession(wt('/shell'), { '/shell': 'p4' }, tabs, true)).toBeNull()
    expect(viewedSession(wt('/empty'), {}, tabs, true)).toBeNull()
  })
})

describe('sidebar rows', () => {
  it('waiting badge', () => {
    expect(chatBadge('waiting')).toEqual({ label: 'Aguardando você', tone: 'wait' })
  })

  it('unread badge', () => {
    expect(chatBadge('unread')).toEqual({ label: 'Nova resposta', tone: 'run' })
    expect(chatBadge(null)).toBeNull()
  })

  it('sorts waiting unread pinned recent', () => {
    const c = (id: string, pending: Pending, pinned: boolean, lastAt: number) => ({ id, pending, pinned, lastAt })
    const list = [
      c('old', null, false, 1),
      c('pin', null, true, 2),
      c('new', null, false, 9),
      c('unread', 'unread', false, 3),
      c('wait-old', 'waiting', false, 4),
      c('wait-new', 'waiting', false, 8),
      c('unread-pin', 'unread', true, 1)
    ]
    const before = list.map((x) => x.id)
    expect(sortChats(list).map((x) => x.id)).toEqual(['wait-new', 'wait-old', 'unread', 'unread-pin', 'pin', 'new', 'old'])
    expect(list.map((x) => x.id)).toEqual(before)
  })

  it('pending chats stay visible', () => {
    const none = { active: false, pinned: false, open: false }
    expect(chatVisible({ ...none, pending: 'waiting' })).toBe(true)
    expect(chatVisible({ ...none, pending: 'unread' })).toBe(true)
    expect(chatVisible({ ...none, pending: null })).toBe(false)
    expect(chatVisible({ ...none, active: true, pending: null })).toBe(true)
    expect(chatVisible({ ...none, pinned: true, pending: null })).toBe(true)
    expect(chatVisible({ ...none, open: true, pending: null })).toBe(true)
  })
})

describe('routing', () => {
  it('toast only when focused and not viewing', () => {
    expect(routeAttention('attention', prefs(), here).toast).toBe(true)
    expect(routeAttention('attention', prefs(), away).toast).toBe(false)
    expect(routeAttention('attention', prefs(), viewing).toast).toBe(false)
    expect(routeAttention('attention', prefs({ toasts: false }), here).toast).toBe(false)
  })

  it('inbox keeps the 50 newest, never for the viewed chat', () => {
    expect(routeAttention('attention', prefs(), away).center).toBe(true)
    expect(routeAttention('attention', prefs(), here).center).toBe(true)
    expect(routeAttention('attention', prefs(), viewing).center).toBe(false)
    expect(routeAttention('attention', prefs({ center: false }), away).center).toBe(false)

    let list: AttentionItem[] = []
    const items = Array.from({ length: 55 }, (_, i) => item({ id: `n${i}`, read: true }))
    for (const it of items) list = pushInbox(list, it)
    expect(list).toHaveLength(50)
    expect(list[0].id).toBe('n54')
    expect(list[49].id).toBe('n5')
    // Stored as unread.
    expect(list.every((x) => x.read === false)).toBe(true)
    const kept = pushInbox(list, item({ id: 'x' }))
    expect(kept).not.toBe(list)
    expect(list[0].id).toBe('n54')
  })

  it('unread count', () => {
    expect(unreadCount([])).toBe(0)
    expect(unreadCount([item(), item({ read: true }), item()])).toBe(2)
  })

  it('reading a session marks its items read', () => {
    const list = [item({ sessionId: 'a' }), item({ sessionId: 'b' }), item({ sessionId: 'a', id: 'a2' })]
    const next = readInbox(list, 'a')
    expect(next.map((x) => x.read)).toEqual([true, false, true])
    expect(unreadCount(next)).toBe(1)
    expect(list.map((x) => x.read)).toEqual([false, false, false])
  })

  it('mark all read', () => {
    const list = [item(), item({ sessionId: 'b' }), item({ read: true })]
    const next = markAllRead(list)
    expect(next.map((x) => x.read)).toEqual([true, true, true])
    expect(next).toHaveLength(3)
    expect(unreadCount(next)).toBe(0)
    expect(list.map((x) => x.read)).toEqual([false, false, true])
  })

  it('toast queue keeps the 3 newest', () => {
    let list: AttentionItem[] = []
    for (const id of ['a', 'b', 'c']) list = pushToast(list, item({ id }))
    expect(list.map((x) => x.id)).toEqual(['a', 'b', 'c'])
    const next = pushToast(list, item({ id: 'd' }))
    expect(next.map((x) => x.id)).toEqual(['b', 'c', 'd'])
    expect(list.map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })

  it('toast lasts 10s', () => {
    expect(toastMs('attention')).toBe(10_000)
  })

  it('desktop follows enabled and focus', () => {
    expect(routeAttention('attention', prefs(), away).desktop).toBe(true)
    expect(routeAttention('attention', prefs(), here).desktop).toBe(false)
    expect(routeAttention('attention', prefs({ whenFocused: true }), here).desktop).toBe(true)
    expect(routeAttention('attention', prefs({ enabled: false }), away).desktop).toBe(false)
    expect(routeAttention('attention', prefs({ enabled: false, whenFocused: true }), here).desktop).toBe(false)
  })

  it('badge counts waiting only', () => {
    expect(badgeCount({ waiting: 2, unread: 3 }, true)).toBe(2)
    expect(badgeCount({ waiting: 1, unread: 2 }, true)).toBe(1)
    expect(badgeCount({ waiting: 0, unread: 2 }, true)).toBe(0)
    expect(badgeCount({ waiting: 0, unread: 0 }, true)).toBe(0)
  })

  it('badge is 0 when dockBadge is off', () => {
    expect(badgeCount({ waiting: 2, unread: 3 }, false)).toBe(0)
  })

  it('bounce only for attention when unfocused', () => {
    expect(routeAttention('attention', prefs(), away).bounce).toBe(true)
    expect(routeAttention('attention', prefs(), here).bounce).toBe(false)
    expect(routeAttention('attention', prefs({ dockBounce: false }), away).bounce).toBe(false)
  })

  it('app sound plays the chosen sound unless viewing', () => {
    expect(routeAttention('attention', prefs(), away).appSound).toBe(true)
    expect(routeAttention('attention', prefs(), here).appSound).toBe(true)
    expect(routeAttention('attention', prefs({ sounds: { attention: 'file:meu-som-0a1b2c3d.mp3' } }), away).appSound).toBe(true)
    expect(routeAttention('attention', prefs(), viewing).appSound).toBe(false)
  })

  it('no app sound for none or appSound off', () => {
    expect(routeAttention('attention', prefs({ sounds: { attention: 'none' } }), away).appSound).toBe(false)
    expect(routeAttention('attention', prefs({ appSound: false }), away).appSound).toBe(false)
    expect(routeAttention('attention', prefs({ appSound: false }), here).appSound).toBe(false)
  })

  it('desktop is silent when the app sound plays', () => {
    expect(routeAttention('attention', prefs(), away)).toMatchObject({ desktop: true, appSound: true, desktopSilent: true })
    // No app sound: the system sound follows `sound`.
    expect(routeAttention('attention', prefs({ appSound: false }), away).desktopSilent).toBe(false)
    expect(routeAttention('attention', prefs({ sounds: { attention: 'none' } }), away).desktopSilent).toBe(false)
    expect(routeAttention('attention', prefs({ appSound: false, sound: false }), away).desktopSilent).toBe(true)
  })

  it('trigger off blocks every channel', () => {
    const silent = { desktop: false, bounce: false, toast: false, center: false, appSound: false }
    const wide = { whenFocused: true }
    for (const ctx of [away, here]) {
      expect(routeAttention('attention', prefs({ ...wide, onAttention: false }), ctx)).toMatchObject(silent)
    }
  })

  it('in-app channels ignore desktop settings', () => {
    for (const desk of [{ enabled: false }, { enabled: true, whenFocused: true }, { sound: false }]) {
      expect(routeAttention('attention', prefs(desk), here)).toMatchObject({ toast: true, center: true, appSound: true })
      expect(routeAttention('attention', prefs(desk), away)).toMatchObject({ toast: false, center: true, appSound: true })
    }
  })
})

describe('attentionKind', () => {
  it('idle reminder announces nothing', () => {
    expect(attentionKind('Notification', 'idle_prompt')).toBeNull()
    expect(attentionKind('Notification', 'permission_prompt')).toBe('attention')
    expect(attentionKind('Notification', null)).toBe('attention')
    expect(attentionKind('Stop', null)).toBeNull()
    expect(attentionKind('PreToolUse', null)).toBeNull()
  })
})

describe('seenOnLive', () => {
  const stop = (sessionId: string, at: number): LiveStatus => ({ sessionId, cwd: '/r', state: 'idle', lastEvent: 'Stop', lastTool: null, at, wait: null, background: [] })

  it('stop while viewing is not pending', () => {
    const seen = seenOnLive({ a: 100 }, 'a', stop('a', 500))
    expect(pendingOf(stop('a', 500), seen.a)).toBeNull()
    // Another chat finishing stays unread.
    const other = seenOnLive({ a: 100 }, 'a', stop('b', 500))
    expect(pendingOf(stop('b', 500), other.b)).toBe('unread')
    expect(seenOnLive({ a: 100 }, null, stop('a', 500))).toEqual({ a: 100 })
  })
})

describe('routeAttention without a window', () => {
  it('without a window the system sound plays', () => {
    const away = { focused: false, viewing: false, hasWindow: false }
    expect(routeAttention('attention', prefs(), away)).toMatchObject({ desktop: true, appSound: false, desktopSilent: false })
    expect(routeAttention('attention', prefs({ sound: false }), away).desktopSilent).toBe(true)
    expect(routeAttention('attention', prefs(), { ...away, hasWindow: true }).desktopSilent).toBe(true)
  })
})

describe('quiet attention', () => {
  it('a finished turn announces nothing', () => {
    expect(attentionKind('Stop', null)).toBeNull()
    expect(attentionKind('Stop', null, null)).toBeNull()
  })

  it('question tools announce attention', () => {
    expect(attentionKind('PreToolUse', null, 'AskUserQuestion')).toBe('attention')
    expect(attentionKind('PreToolUse', null, 'ExitPlanMode')).toBe('attention')
    expect(attentionKind('PreToolUse', null, 'Bash')).toBeNull()
    expect(attentionKind('PostToolUse', null, 'AskUserQuestion')).toBeNull()
  })

  it('question notification texts', () => {
    expect(attentionBody('PreToolUse', 'AskUserQuestion', null)).toBe('Claude tem uma pergunta para você')
    expect(attentionBody('PreToolUse', 'ExitPlanMode', null)).toBe('Claude quer aprovar um plano')
    expect(attentionBody('Notification', null, 'Claude needs your permission to use Bash')).toBe('Claude needs your permission to use Bash')
    expect(attentionBody('Notification', null, null)).toBe('Claude aguarda você')
  })
})

describe('cleanup items', () => {
  const none = { desktop: false, bounce: false, toast: false, appSound: false }

  it('cleanup goes only to the center', () => {
    for (const ctx of [away, here, viewing]) expect(routeAttention('cleanup', prefs(), ctx)).toMatchObject({ ...none, center: true })
    // Nothing that reaches the user about Claude applies: not even with every channel on and the window unfocused.
    expect(routeAttention('cleanup', prefs({ whenFocused: true }), away)).toMatchObject({ ...none, center: true })
    expect(routeAttention('cleanup', prefs({ onAttention: false }), away)).toMatchObject({ ...none, center: true })
  })

  it('cleanup respects the center preference', () => {
    expect(routeAttention('cleanup', prefs({ center: false }), away)).toMatchObject({ ...none, center: false })
  })

  it('inboxClick reads a cleanup item and opens the chat of an attention item', () => {
    // A removed worktree has no chat: read or unread, the click only marks the item read.
    expect(inboxClick(item({ kind: 'cleanup', sessionId: '', read: false }))).toBe('read')
    expect(inboxClick(item({ kind: 'cleanup', sessionId: '', read: true }))).toBe('read')
    expect(inboxClick(item({ kind: 'attention', read: false }))).toBe('open-chat')
    expect(inboxClick(item({ kind: 'attention', read: true }))).toBe('open-chat')
  })

  it('readInboxItem marks one item', () => {
    const a = item({ id: 'a', kind: 'cleanup', sessionId: '' })
    const b = item({ id: 'b', kind: 'cleanup', sessionId: '' })
    const c = item({ id: 'c' })
    expect(readInboxItem([a, b, c], 'b').map((x) => [x.id, x.read])).toEqual([
      ['a', false],
      ['b', true],
      ['c', false]
    ])
  })
})
