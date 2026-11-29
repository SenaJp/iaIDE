import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, prefsToStore, withDefaults } from '../src/shared/preferences'
import { liveLabel } from '../src/shared/waitReason'
import type { LiveStatus, Preferences, Project, PtyInfo, SessionSummary, TimelineItem, Worktree } from '../src/shared/types'
import {
  CHAT_CLOSED,
  activeAfterRemoteOpen,
  EMPTY_TABS,
  PROMPT_MAX,
  QUICK_KEYS,
  RECONNECTING,
  UNPAIRED,
  backoffMs,
  banner,
  chatAfterExit,
  closeEvent,
  connReducer,
  connStart,
  conversationItems,
  deviceName,
  groupTabs,
  keyBytes,
  lastSeenText,
  modalView,
  pairUrl,
  promptBytes,
  promptCheck,
  recentToResume,
  revokeConfirm,
  setupUrl,
  waitStrip,
  type ConnState
} from '../src/shared/remote'

describe('input rules', () => {
  it('RA-34 prompt is a bracketed paste followed by Enter', () => {
    expect(promptBytes('oi')).toBe('\x1b[200~oi\x1b[201~\r')
    expect(promptBytes('linha 1\nlinha 2')).toBe('\x1b[200~linha 1\nlinha 2\x1b[201~\r')
  })

  it('RA-35 empty and over-long prompts cannot be sent', () => {
    expect(PROMPT_MAX).toBe(20000)
    expect(promptCheck('')).toEqual({ ok: false, message: null })
    expect(promptCheck('   \n ')).toEqual({ ok: false, message: null })
    expect(promptCheck('x'.repeat(20001))).toEqual({ ok: false, message: 'Prompt muito longo' })
    expect(promptCheck('x'.repeat(20000))).toEqual({ ok: true, message: null })
    expect(promptCheck('oi')).toEqual({ ok: true, message: null })
    expect(promptCheck('😀'.repeat(20000))).toEqual({ ok: true, message: null })
    expect(promptCheck('😀'.repeat(20001))).toEqual({ ok: false, message: 'Prompt muito longo' })
  })

  it('RA-36 each quick key writes its exact bytes', () => {
    const want: [string, string, string][] = [
      ['esc', 'Esc', '\x1b'],
      ['enter', 'Enter', '\r'],
      ['up', '↑', '\x1b[A'],
      ['down', '↓', '\x1b[B'],
      ['tab', 'Tab', '\t'],
      ['shift-tab', 'Shift+Tab', '\x1b[Z'],
      ['1', '1', '1'],
      ['2', '2', '2'],
      ['3', '3', '3'],
      ['ctrl-c', 'Ctrl+C', '\x03']
    ]
    expect(QUICK_KEYS.map((k) => [k.id, k.label, k.bytes])).toEqual(want)
    for (const [id, , bytes] of want) expect(keyBytes(id)).toBe(bytes)
    expect(keyBytes('rm -rf')).toBeNull()
    expect(keyBytes('')).toBeNull()
  })
})

describe('device name', () => {
  it('RA-15 device is named from its user agent', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'
    const ipadOld = 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Version/16.0 Mobile/15E148 Safari/604.1'
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15'
    expect(deviceName(iphone, 5)).toBe('iPhone')
    expect(deviceName(ipadOld, 5)).toBe('iPad')
    // iPadOS Safari reports itself as a Mac; touch points tell them apart.
    expect(deviceName(mac, 5)).toBe('iPad')
    expect(deviceName(mac, 0)).toBe('Aparelho')
    expect(deviceName('', 0)).toBe('Aparelho')
  })
})

describe('connection', () => {
  const closeN = (n: number): ConnState => {
    let s = connReducer(connStart, { type: 'open' })
    for (let i = 0; i < n; i++) s = connReducer(s, { type: 'close' })
    return s
  }

  it('RA-40 a drop shows the reconnect strip and retries at 1, 2, 4, 8, 16, then 30 s', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 20].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000])
    const one = closeN(1)
    expect(one.phase).toBe('reconnecting')
    expect(banner(one)).toBe(RECONNECTING)
    expect(RECONNECTING).toBe('Desconectado — reconectando…')
    expect(one.retryInMs).toBe(1000)
    expect(closeN(2).retryInMs).toBe(2000)
    expect(closeN(6).retryInMs).toBe(30000)
    expect(closeN(9).retryInMs).toBe(30000)
    expect(banner(connReducer(connStart, { type: 'open' }))).toBeNull()
  })

  it('RA-41 reconnecting hides the strip and asks for a reload', () => {
    const back = connReducer(closeN(3), { type: 'open' })
    expect(back.phase).toBe('online')
    expect(banner(back)).toBeNull()
    expect(back.reload).toBe(true)
    expect(back.retryInMs).toBeNull()
    // The first connection loads normally; it is not a reload.
    expect(connReducer(connStart, { type: 'open' }).reload).toBe(false)
    // After the retry succeeds, the backoff starts over.
    expect(connReducer(back, { type: 'close' }).retryInMs).toBe(1000)
  })

  it('RA-42 a socket closed with 4401 reads as unpaired; any other close is a drop', () => {
    expect(closeEvent(4401)).toEqual({ type: 'unauthorized' })
    for (const code of [1000, 1006, 4403, 1001]) expect(closeEvent(code)).toEqual({ type: 'close' })
    const s = connReducer(connReducer(connStart, { type: 'open' }), closeEvent(4401))
    expect(s.phase).toBe('unpaired')
    expect(s.retryInMs).toBeNull()
  })

  it('RA-42 a 401 shows the unpaired screen and stops retrying', () => {
    expect(UNPAIRED).toBe('Aparelho não pareado. Escaneie o QR em Aparelhos no iaIDE.')
    const s = connReducer(closeN(2), { type: 'unauthorized' })
    expect(s.phase).toBe('unpaired')
    expect(s.retryInMs).toBeNull()
    expect(banner(s)).toBeNull()
    const after = connReducer(s, { type: 'close' })
    expect(after.phase).toBe('unpaired')
    expect(after.retryInMs).toBeNull()
    expect(connReducer(s, { type: 'open' }).phase).toBe('unpaired')
  })
})

describe('modal', () => {
  const on = { enabled: true, error: null, addresses: ['192.168.0.10'], chosen: null, token: 'tok_123', fingerprint: 'AB:CD' }

  it('RA-10 off shows the notice and the preferences button', () => {
    expect(modalView({ ...on, enabled: false })).toEqual({ kind: 'off', text: 'Acesso remoto desligado', action: 'Abrir Preferências', error: null })
    expect(modalView({ ...on, enabled: false, error: 'Porta 47100 em uso' })).toMatchObject({ kind: 'off', error: 'Porta 47100 em uso' })
  })

  it('RA-11 on shows the install QR, the pair QR and the fingerprint', () => {
    expect(setupUrl('192.168.0.10')).toBe('http://192.168.0.10:47101/')
    expect(pairUrl('192.168.0.10', 'tok_123')).toBe('https://192.168.0.10:47100/pair#t=tok_123')
    expect(modalView(on)).toEqual({
      kind: 'on',
      address: '192.168.0.10',
      selector: null,
      setup: { label: '1. Instalar certificado', url: 'http://192.168.0.10:47101/' },
      pair: { label: '2. Parear', url: 'https://192.168.0.10:47100/pair#t=tok_123' },
      fingerprint: 'AB:CD'
    })
  })

  it('RA-12 more than one address shows a selector and both QRs follow the choice', () => {
    const two = { ...on, addresses: ['192.168.0.10', '100.64.1.2'] }
    const first = modalView(two)
    expect(first).toMatchObject({ kind: 'on', address: '192.168.0.10', selector: ['192.168.0.10', '100.64.1.2'] })
    const chosen = modalView({ ...two, chosen: '100.64.1.2' })
    expect(chosen).toMatchObject({
      address: '100.64.1.2',
      setup: { url: 'http://100.64.1.2:47101/' },
      pair: { url: 'https://100.64.1.2:47100/pair#t=tok_123' }
    })
    // A choice that left the machine (Wi-Fi changed) falls back to the first address.
    expect(modalView({ ...two, chosen: '10.0.0.9' })).toMatchObject({ address: '192.168.0.10' })
    expect(modalView({ ...on, addresses: [] })).toEqual({ kind: 'offline', text: 'Mac sem rede. Conecte a uma rede Wi-Fi ou VPN.' })
  })

  it('RA-21 device row reads connected or last access', () => {
    const at = new Date(2026, 10, 29, 9, 5).getTime()
    expect(lastSeenText(at, true)).toBe('Conectado agora')
    expect(lastSeenText(at, false)).toBe('Último acesso 29/11 09:05')
    expect(lastSeenText(null, false)).toBe('Nunca conectado')
  })

  it('RA-22 revoke asks for confirmation naming the device', () => {
    expect(revokeConfirm('iPhone')).toBe('Revogar iPhone? Ele precisará escanear o QR de novo.')
  })
})

describe('phone views', () => {
  const project = (id: string, name: string, repoPath: string): Project => ({ id, name, repoPath, createdAt: 0, color: null, pinnedAt: null, emoji: null, principalBranch: null })
  const wt = (projectId: string, p: string, isMain = false): Worktree => ({ path: p, projectId, branch: null, head: '', title: '', isMain, locked: false, createdAt: null, ephemeral: false })
  const pty = (ptyId: string, cwd: string, sessionId: string | null, title = ptyId, mode: PtyInfo['mode'] = 'new'): PtyInfo => ({ ptyId, cwd, mode, sessionId, title })
  const live = (sessionId: string, state: LiveStatus['state'], extra: Partial<LiveStatus> = {}): LiveStatus => ({ sessionId, cwd: '', state, lastEvent: '', lastTool: null, at: 0, wait: null, background: [], ...extra })

  it('RA-25 tabs are grouped by project name with their live status', () => {
    const projects = [project('b', 'Beta', '/r/beta'), project('a', 'Alfa', '/r/alfa')]
    const worktrees = { a: [wt('a', '/r/alfa', true), wt('a', '/r/alfa-wt-x')], b: [wt('b', '/r/beta', true)] }
    const ptys = [pty('p1', '/r/beta/src', 's1', 'Bug'), pty('p2', '/r/alfa-wt-x', 's2', 'Feature'), pty('p3', '/r/alfa', 's3', 'Docs'), pty('p4', '/tmp/x', null, 'Solto')]
    const lives = { s1: live('s1', 'running', { lastTool: 'Bash' }), s2: live('s2', 'waiting', { wait: { kind: 'permission', tool: 'Bash' } as LiveStatus['wait'] }) }
    const groups = groupTabs(ptys, projects, worktrees, lives)
    expect(groups.map((g) => g.project)).toEqual(['Alfa', 'Beta', 'Outros'])
    expect(groups[0].tabs.map((t) => [t.ptyId, t.title])).toEqual([['p2', 'Feature'], ['p3', 'Docs']])
    expect(groups[0].tabs[0].status).toEqual(liveLabel(lives.s2))
    expect(groups[0].tabs[1].status).toBeNull()
    expect(groups[1].tabs[0]).toEqual({ ptyId: 'p1', sessionId: 's1', title: 'Bug', status: { text: 'Rodando · Bash', tone: 'run' } })
    expect(groups[2].tabs.map((t) => t.ptyId)).toEqual(['p4'])
  })

  it('RA-25 shell tabs are not chats', () => {
    const groups = groupTabs([pty('p1', '/r/alfa', null, 'zsh', 'shell')], [project('a', 'Alfa', '/r/alfa')], {}, {})
    expect(groups).toEqual([])
  })

  it('RA-27 no tabs reads the empty text', () => {
    expect(groupTabs([], [], {}, {})).toEqual([])
    expect(EMPTY_TABS).toBe('Nenhum chat aberto no Mac.')
  })

  it('RA-29 conversation keeps user, assistant and one line per tool', () => {
    const item = (kind: TimelineItem['kind'], text: string, toolName?: string): TimelineItem => ({ uuid: kind + text, kind, ts: 0, text, toolName })
    const items = [
      item('user', 'faça X'),
      item('thinking', 'hmm'),
      item('tool_use', 'npm test', 'Bash'),
      item('tool_result', '680 passed'),
      item('system', 'compact'),
      item('assistant', '**Pronto**')
    ]
    expect(conversationItems(items)).toEqual([
      { uuid: 'userfaça X', kind: 'user', text: 'faça X' },
      { uuid: 'tool_usenpm test', kind: 'tool', text: 'Bash: npm test' },
      { uuid: 'assistant**Pronto**', kind: 'assistant', text: '**Pronto**' }
    ])
  })

  it('RA-37 a waiting chat shows the Mac wait reason; others show none', () => {
    const waiting = live('s', 'waiting', { wait: { kind: 'permission', tool: 'Bash' } as LiveStatus['wait'] })
    expect(waitStrip(waiting)).toBe(liveLabel(waiting)!.text)
    expect(waitStrip(live('s', 'waiting'))).toBe(liveLabel(live('s', 'waiting'))!.text)
    expect(waitStrip(live('s', 'running'))).toBeNull()
    expect(waitStrip(live('s', 'idle'))).toBeNull()
    expect(waitStrip(undefined)).toBeNull()
  })

  it('RA-39 the open chat closing on the Mac returns to the list with a notice', () => {
    expect(CHAT_CLOSED).toBe('Chat encerrado no Mac')
    expect(chatAfterExit('p1', 'p1')).toEqual({ view: 'list', notice: 'Chat encerrado no Mac' })
    expect(chatAfterExit('p1', 'p2')).toBeNull()
    expect(chatAfterExit(null, 'p2')).toBeNull()
  })

  it('RA-44 resume lists the 20 most recent chats not open on the Mac', () => {
    const s = (id: string, lastAt: number, background = false): SessionSummary => ({ id, lastAt, background }) as SessionSummary
    const sessions = Array.from({ length: 30 }, (_, i) => s('s' + i, i))
    sessions.push(s('bg', 999, true))
    const list = recentToResume(sessions, ['s29', 's28'])
    expect(list).toHaveLength(20)
    expect(list[0].id).toBe('s27')
    expect(list.map((x) => x.id)).not.toContain('s29')
    expect(list.map((x) => x.id)).not.toContain('bg')
    expect(list[19].id).toBe('s8')
  })
})

describe('preference', () => {
  it('RA-02 preference: remote access is off by default and an "on" survives a restart', () => {
    expect(DEFAULT_PREFERENCES.remoteAccess).toBe(false)
    expect(withDefaults(null).remoteAccess).toBe(false)
    expect(withDefaults({ theme: 'iaide' }).remoteAccess).toBe(false)
    expect(withDefaults(JSON.parse(JSON.stringify({ ...DEFAULT_PREFERENCES, remoteAccess: true }))).remoteAccess).toBe(true)
    for (const bad of ['true', 1, null, {}]) expect(withDefaults({ remoteAccess: bad } as unknown as Partial<Preferences>).remoteAccess).toBe(false)
  })
})

describe('mac tabs', () => {
  it('RA-46 a chat opened by a device does not change the Mac\'s active tab', () => {
    const t = { ptyId: 'p9', cwd: '/r/alfa', mode: 'new' as const, sessionId: null, title: 'novo' }
    const active = { '/r/alfa': 'p1', '/r/beta': 'p2' }
    expect(activeAfterRemoteOpen(active, t)).toEqual(active)
    // A folder with no tab yet shows the new one (nothing else was on screen there).
    expect(activeAfterRemoteOpen({ '/r/beta': 'p2' }, t)).toEqual({ '/r/beta': 'p2', '/r/alfa': 'p9' })
    expect(activeAfterRemoteOpen({ '/r/alfa': null }, t)).toEqual({ '/r/alfa': 'p9' })
  })
})

describe('saving preferences', () => {
  it('RA-02 store: a window\'s copy never changes remote access; the rest is saved', () => {
    const off = { ...DEFAULT_PREFERENCES, remoteAccess: false }
    const on = { ...DEFAULT_PREFERENCES, remoteAccess: true }
    expect(prefsToStore({ ...on, theme: 'x' }, off)).toEqual({ ...off, theme: 'x' })
    expect(prefsToStore({ ...off, terminalFontSize: 14 }, on)).toEqual({ ...on, terminalFontSize: 14 })
  })
})
