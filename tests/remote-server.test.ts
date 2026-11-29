import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import tls from 'node:tls'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { RemoteCerts, type StoredCa, mobileconfig } from '../src/main/services/remote/certs'
import { WebSocket } from 'ws'
import { DeviceStore } from '../src/main/services/remote/devices'
import { TermMirror } from '../src/main/services/remote/mirror'
import { type OpenRequest, PortInUseError, RemoteServer, type RemoteServerDeps, type RemoteState } from '../src/main/services/remote/server'
import { PairingTokens } from '../src/main/services/remote/tokens'
import { PAIR_EXPIRED } from '../src/shared/remote'
import { type Line, type Patch, applyPatch } from '../src/shared/remoteTerm'
import type { PtyInfo, SessionSummary } from '../src/shared/types'

// RSA keys are generated here: a loaded machine (the whole suite in parallel) needs more than the 5 s default.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 })

let stored: StoredCa | null = null
const certs = new RemoteCerts({ load: () => stored, save: (c) => (stored = c), seal: (s) => s, unseal: (s) => s, now: Date.now, hostname: 'macbook' })
let ca: { certPem: string; fingerprint: string }
let leaf: { certPem: string; keyPem: string }

beforeAll(() => {
  ca = certs.ca()
  leaf = certs.leaf(['127.0.0.1'])
})

interface Res {
  status: number
  headers: http.IncomingHttpHeaders
  body: string
}

function get(url: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Res> {
  const lib = url.startsWith('https') ? https : http
  return new Promise((resolve, reject) => {
    const req = lib.request(url, { method: o.method ?? 'GET', headers: o.headers, ca: ca.certPem }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end(o.body)
  })
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'

let tmp: string
let db: Db
let tokens: PairingTokens
let devices: DeviceStore
let mirror: TermMirror
let resized: string[]
const writes: [string, string][] = []
const opened: OpenRequest[] = []

const pty = (ptyId: string, cwd: string, sessionId: string | null): PtyInfo => ({ ptyId, cwd, mode: 'new', sessionId, title: ptyId })
const session = (id: string, cwd: string, lastAt: number): SessionSummary => ({ id, cwd, lastAt, background: false }) as SessionSummary
let state: RemoteState
let sessions: SessionSummary[]

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-remote-srv-')))
  db = openDb(path.join(tmp, 'index.db'))
  tokens = new PairingTokens()
  devices = new DeviceStore(db)
  mirror = new TermMirror()
  resized = []
  const resize = mirror.resize.bind(mirror)
  mirror.resize = (id, cols, rows) => {
    resized.push(`${id} ${cols}x${rows}`)
    resize(id, cols, rows)
  }
  writes.length = 0
  opened.length = 0
  state = {
    ptys: [pty('p1', '/r/alfa', 's1')],
    live: {},
    projects: [{ id: 'a', name: 'Alfa', repoPath: '/r/alfa', createdAt: 0, color: null, pinnedAt: null, emoji: null, principalBranch: null }],
    worktrees: { a: [{ path: '/r/alfa-wt-x', projectId: 'a', branch: 'x', head: '', title: 'x', isMain: false, locked: false, createdAt: null, ephemeral: false }] },
    theme: { ansi: [], ui: {} }
  }
  sessions = [session('s1', '/r/alfa', 30), session('s2', '/r/alfa-wt-x', 20), session('s3', '/r/alfa', 10)]
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

const logs: string[] = []
const deps = (over: Partial<RemoteServerDeps> = {}): RemoteServerDeps => ({
  api: {
    state: async () => state,
    timeline: async (id) => [{ uuid: 'u1', kind: 'user', ts: 0, text: 'oi ' + id }],
    sessions: async () => sessions,
    open: async (req) => {
      opened.push(req)
      return pty('p9', req.cwd, req.mode === 'resume' ? req.sessionId : null)
    },
    write: (ptyId, data) => void writes.push([ptyId, data])
  },
  devices,
  tokens,
  mirror,
  staticFile: async (p) => (p === '/remote.html' ? { body: Buffer.from('<html>phone</html>'), type: 'text/html; charset=utf-8' } : null),
  ca: () => ca,
  profile: () => mobileconfig(ca.certPem),
  log: (l) => logs.push(l),
  ...over
})

let server: RemoteServer | null = null
let ports = { httpsPort: 0, httpPort: 0 }
async function start(over: Partial<RemoteServerDeps> = {}): Promise<RemoteServer> {
  server = new RemoteServer(deps(over))
  ports = await server.listen({ httpsPort: 0, httpPort: 0, host: '127.0.0.1', leaf })
  return server
}

afterEach(async () => {
  await server?.close()
  server = null
  logs.length = 0
})

describe('setup listener', () => {
  it('RA-08 the HTTP port answers only the setup page and the profile', async () => {
    await start()
    const base = `http://127.0.0.1:${ports.httpPort}`
    const page = await get(base + '/')
    expect(page.status).toBe(200)
    expect(page.headers['content-type']).toBe('text/html; charset=utf-8')
    const prof = await get(base + '/ca.mobileconfig')
    expect(prof.status).toBe(200)
    expect(prof.headers['content-type']).toBe('application/x-apple-aspen-config')
    expect(prof.body).toBe(mobileconfig(ca.certPem))
    for (const p of ['/pair', '/api/state', '/remote.html', '/assets/x.js', '/ca.mobileconfig.bak', '/index.html', '/ws']) expect((await get(base + p)).status, p).toBe(404)
    expect((await get(base + '/', { method: 'POST' })).status).toBe(404)
  })

  it('RA-13 page shows the CA fingerprint, the download button and both Ajustes steps', async () => {
    await start()
    const page = (await get(`http://127.0.0.1:${ports.httpPort}/`)).body
    expect(page).toContain(ca.fingerprint)
    expect(page).toContain('<a class="btn" href="/ca.mobileconfig">Baixar certificado</a>')
    expect(page).toContain('Ajustes › Geral › VPN e Gerenciamento de Dispositivos › instalar iaIDE Remote CA')
    expect(page).toContain('Ajustes › Geral › Sobre › Ajustes de Confiança de Certificados › ativar iaIDE Remote CA')
  })

  it('RA-04 server: a busy port rejects naming it and leaves nothing listening', async () => {
    const blocker = net.createServer()
    await new Promise<void>((r) => blocker.listen(0, '127.0.0.1', r))
    const busy = (blocker.address() as net.AddressInfo).port
    const free = net.createServer()
    await new Promise<void>((r) => free.listen(0, '127.0.0.1', r))
    const freePort = (free.address() as net.AddressInfo).port
    await new Promise<void>((r) => free.close(() => r()))
    const s = new RemoteServer(deps())
    const err = await s.listen({ httpsPort: freePort, httpPort: busy, host: '127.0.0.1', leaf }).catch((e) => e)
    expect(err).toBeInstanceOf(PortInUseError)
    expect(err.port).toBe(busy)
    // The HTTPS port that did bind was released.
    const again = net.createServer()
    await new Promise<void>((resolve, reject) => again.once('error', reject).listen(freePort, '127.0.0.1', resolve))
    await new Promise<void>((r) => again.close(() => r()))
    await new Promise<void>((r) => blocker.close(() => r()))
  })
})

const api = (p: string): string => `https://127.0.0.1:${ports.httpsPort}${p}`
const pairWith = (token: string, ua = IPHONE, touch = 5): Promise<Res> =>
  get(api('/api/pair'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify({ token, touch }) })
const cookieFrom = (r: Res): string => String(r.headers['set-cookie']?.[0]).split(';')[0]
async function paired(): Promise<string> {
  return cookieFrom(await pairWith(tokens.current().token))
}

describe('pairing over https', () => {
  it('RA-15 pair: a valid token registers the device by its user agent and sets the device cookie', async () => {
    await start()
    const r = await pairWith(tokens.current().token)
    expect(r.status).toBe(200)
    expect(JSON.parse(r.body)).toEqual({ name: 'iPhone' })
    const set = r.headers['set-cookie']![0]
    expect(set).toMatch(/^iaide_device=[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=34560000$/)
    expect(devices.list().map((d) => d.name)).toEqual(['iPhone'])
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15'
    expect(JSON.parse((await pairWith(tokens.current().token, mac, 5)).body)).toEqual({ name: 'iPad' })
  })

  it('RA-16 pair: a reused, wrong or missing token is refused with 403', async () => {
    await start()
    const t = tokens.current().token
    expect((await pairWith(t)).status).toBe(200)
    const again = await pairWith(t)
    expect(again.status).toBe(403)
    expect(JSON.parse(again.body)).toEqual({ error: PAIR_EXPIRED })
    expect(again.headers['set-cookie']).toBeUndefined()
    expect((await pairWith('x'.repeat(43))).status).toBe(403)
    expect((await get(api('/api/pair'), { method: 'POST', body: 'not json' })).status).toBe(403)
    expect(devices.list()).toHaveLength(1)
  })

  it('RA-17 pair: the sixth invalid try in a minute gets 429', async () => {
    await start()
    for (let i = 0; i < 5; i++) expect((await pairWith('bad')).status).toBe(403)
    expect((await pairWith('bad')).status).toBe(429)
    expect((await pairWith(tokens.current().token)).status).toBe(429)
  })

  it('RA-47 pair: pairing is logged with the device id and IP', async () => {
    await start()
    await pairWith(tokens.current().token)
    expect(logs).toEqual([`[remote] pair ${devices.list()[0].id} 127.0.0.1`])
  })
})

describe('api', () => {
  it('RA-19 api: without a valid cookie every api route is 401; the client page is served without one', async () => {
    await start()
    for (const [m, p] of [['GET', '/api/state'], ['GET', '/api/timeline/s1'], ['GET', '/api/recent'], ['POST', '/api/open'], ['GET', '/api/whatever']]) {
      expect((await get(api(p), { method: m })).status, p).toBe(401)
      expect((await get(api(p), { method: m, headers: { Cookie: 'iaide_device=forged.AAAA' } })).status, p).toBe(401)
    }
    for (const p of ['/', '/pair', '/remote.html']) {
      const r = await get(api(p))
      expect(r.status, p).toBe(200)
      expect(r.body).toBe('<html>phone</html>')
    }
    expect((await get(api('/src/main/index.ts'))).status).toBe(404)
    expect(opened).toEqual([])
  })

  it('RA-24 api: a paired cookie reads the state without pairing again, also after a restart', async () => {
    await start()
    const cookie = await paired()
    const r = await get(api('/api/state'), { headers: { Cookie: cookie } })
    expect(r.status).toBe(200)
    expect(JSON.parse(r.body)).toEqual(state)
    await server!.close()
    await start()
    expect((await get(api('/api/state'), { headers: { Cookie: `other=1; ${cookie}` } })).status).toBe(200)
    expect(JSON.parse((await get(api('/api/timeline/s1'), { headers: { Cookie: cookie } })).body)).toEqual([{ uuid: 'u1', kind: 'user', ts: 0, text: 'oi s1' }])
  })

  it('RA-44 api: recent lists chats not open on the Mac; resume opens the chosen one in its own folder', async () => {
    await start()
    const cookie = await paired()
    const recent = JSON.parse((await get(api('/api/recent'), { headers: { Cookie: cookie } })).body) as SessionSummary[]
    expect(recent.map((s) => s.id)).toEqual(['s2', 's3'])
    const post = (body: unknown): Promise<Res> => get(api('/api/open'), { method: 'POST', headers: { Cookie: cookie }, body: JSON.stringify(body) })
    const r = await post({ mode: 'resume', sessionId: 's2', cwd: '/etc' })
    expect(r.status).toBe(200)
    expect(opened).toEqual([{ mode: 'resume', cwd: '/r/alfa-wt-x', sessionId: 's2' }])
    expect(JSON.parse(r.body)).toEqual(pty('p9', '/r/alfa-wt-x', 's2'))
    expect((await post({ mode: 'resume', sessionId: 'nope' })).status).toBe(400)
    expect(opened).toHaveLength(1)
  })

  it('RA-45 api: a new chat opens only in a folder the Mac lists', async () => {
    await start()
    const cookie = await paired()
    const post = (body: unknown): Promise<Res> => get(api('/api/open'), { method: 'POST', headers: { Cookie: cookie }, body: JSON.stringify(body) })
    expect((await post({ mode: 'new', cwd: '/r/alfa-wt-x' })).status).toBe(200)
    expect((await post({ mode: 'new', cwd: '/r/alfa' })).status).toBe(200)
    expect(opened).toEqual([
      { mode: 'new', cwd: '/r/alfa-wt-x' },
      { mode: 'new', cwd: '/r/alfa' }
    ])
    expect((await post({ mode: 'new', cwd: '/tmp' })).status).toBe(400)
    expect((await post({ mode: 'shell', cwd: '/r/alfa' })).status).toBe(400)
    expect(opened).toHaveLength(2)
  })

  it('RA-06 server: a new leaf is served to new connections without restarting', async () => {
    const s = await start()
    const serial = (): Promise<string> =>
      new Promise((resolve, reject) => {
        const c = tls.connect({ host: '127.0.0.1', port: ports.httpsPort, ca: ca.certPem }, () => {
          resolve(c.getPeerCertificate().serialNumber)
          c.end()
        })
        c.on('error', reject)
      })
    const before = await serial()
    const next = certs.leaf(['127.0.0.1', '10.9.9.9'])
    s.setLeaf(next)
    const after = await serial()
    expect(after).not.toBe(before)
    expect(after).toBe(new (await import('node:crypto')).X509Certificate(next.certPem).serialNumber)
  })
})

interface Sock {
  ws: WebSocket
  msgs: Record<string, unknown>[]
  closed: Promise<number>
  next: (t: string) => Promise<Record<string, unknown>>
  send: (m: unknown) => void
}

function connect(o: { cookie?: string; origin?: string | null; path?: string } = {}): Promise<Sock> {
  const headers: Record<string, string> = {}
  if (o.cookie) headers.Cookie = o.cookie
  const origin = o.origin === undefined ? `https://127.0.0.1:${ports.httpsPort}` : o.origin
  if (origin) headers.Origin = origin
  const ws = new WebSocket(`wss://127.0.0.1:${ports.httpsPort}${o.path ?? '/ws'}`, { ca: ca.certPem, headers })
  const msgs: Record<string, unknown>[] = []
  const waiters: { t: string; seen: number; resolve: (m: Record<string, unknown>) => void }[] = []
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw))
    msgs.push(m)
    for (const w of [...waiters]) if (m.t === w.t) (waiters.splice(waiters.indexOf(w), 1), w.resolve(m))
  })
  const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)))
  const sock: Sock = {
    ws,
    msgs,
    closed,
    next: (t) => new Promise((resolve) => waiters.push({ t, seen: msgs.length, resolve })),
    send: (m) => ws.send(JSON.stringify(m))
  }
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(sock))
    ws.once('error', reject)
  })
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const lineText = (l: Line): string => l.map((x) => x.text).join('')

describe('websocket', () => {
  it('RA-19 ws: a socket without a valid cookie is closed with 4401; another path is refused', async () => {
    await start()
    expect(await (await connect()).closed).toBe(4401)
    expect(await (await connect({ cookie: 'iaide_device=x.y' })).closed).toBe(4401)
    await expect(connect({ cookie: await paired(), path: '/other' })).rejects.toThrow()
  })

  it('RA-20 a socket from another origin is closed with 4403', async () => {
    await start()
    const cookie = await paired()
    expect(await (await connect({ cookie, origin: 'https://evil.example' })).closed).toBe(4403)
    expect(await (await connect({ cookie, origin: null })).closed).toBe(4403)
    expect(await (await connect({ cookie, origin: `http://127.0.0.1:${ports.httpsPort}` })).closed).toBe(4403)
  })

  it('RA-26 tab and status changes reach every connected device', async () => {
    const s = await start()
    const a = await connect({ cookie: await paired() })
    const b = await connect({ cookie: await paired() })
    const got = [a.next('ptys'), b.next('ptys')]
    s.broadcast({ t: 'ptys', ptys: [pty('p2', '/r/alfa', 's2')] })
    for (const m of await Promise.all(got)) expect(m).toEqual({ t: 'ptys', ptys: [pty('p2', '/r/alfa', 's2')] })
    const live = { sessionId: 's1', cwd: '/r/alfa', state: 'waiting' as const, lastEvent: 'Notification', lastTool: null, at: 1, wait: { kind: 'input' as const }, background: [] }
    const l = a.next('live')
    s.broadcast({ t: 'live', status: live })
    expect(await l).toEqual({ t: 'live', status: live })
  })

  it('RA-30 a transcript change is forwarded to devices', async () => {
    const s = await start()
    const a = await connect({ cookie: await paired() })
    const got = a.next('index')
    s.broadcast({ t: 'index', sessionIds: ['s1'] })
    expect(await got).toEqual({ t: 'index', sessionIds: ['s1'] })
  })

  it('RA-32 ws: watching a tab sends its lines, then patches of new output within 300 ms', async () => {
    await start()
    mirror.write('p1', 'antes\r\n')
    await mirror.flush('p1')
    const a = await connect({ cookie: await paired() })
    const term = a.next('term')
    a.send({ t: 'watch', ptyId: 'p1' })
    const t = (await term) as { ptyId: string; lines: Line[] }
    expect(t.ptyId).toBe('p1')
    expect(t.lines.map(lineText)).toEqual(['antes'])
    const patch = a.next('patch')
    const sent = Date.now()
    mirror.write('p1', 'depois')
    const p = (await patch) as { ptyId: string; patch: Patch }
    expect(Date.now() - sent).toBeLessThan(300)
    expect(p.ptyId).toBe('p1')
    expect(applyPatch(t.lines, p.patch).map(lineText)).toEqual(['antes', 'depois'])
    // A tab the Mac does not have is not watched.
    a.send({ t: 'watch', ptyId: 'ghost' })
    await sleep(100)
    expect(a.msgs.filter((m) => m.t === 'term')).toHaveLength(1)
  })

  it('RA-33 ws: no device message sizes the PTY', async () => {
    await start()
    mirror.resize('p1', 120, 32)
    resized.length = 0
    const a = await connect({ cookie: await paired() })
    a.send({ t: 'watch', ptyId: 'p1' })
    await a.next('term')
    for (const m of [{ t: 'resize', ptyId: 'p1', cols: 40, rows: 20 }, { t: 'watch', ptyId: 'p1', cols: 40, rows: 20 }, { t: 'fit', ptyId: 'p1' }]) a.send(m)
    await sleep(150)
    expect(resized).toEqual([])
    expect(writes).toEqual([])
  })

  it('RA-34 ws: a prompt is written as a bracketed paste plus Enter; invalid prompts write nothing', async () => {
    await start()
    const a = await connect({ cookie: await paired() })
    a.send({ t: 'prompt', ptyId: 'p1', text: 'oi\nmundo' })
    a.send({ t: 'prompt', ptyId: 'p1', text: '' })
    a.send({ t: 'prompt', ptyId: 'p1', text: 'x'.repeat(20001) })
    a.send({ t: 'prompt', ptyId: 'p1', text: 42 })
    await sleep(150)
    expect(writes).toEqual([['p1', '\x1b[200~oi\nmundo\x1b[201~\r']])
  })

  it('RA-36 ws: a quick key writes its bytes; an unknown key writes nothing', async () => {
    await start()
    const a = await connect({ cookie: await paired() })
    for (const key of ['esc', 'shift-tab', 'ctrl-c', 'rm', '\x03']) a.send({ t: 'key', ptyId: 'p1', key })
    await sleep(150)
    expect(writes).toEqual([
      ['p1', '\x1b'],
      ['p1', '\x1b[Z'],
      ['p1', '\x03']
    ])
  })

  it('RA-38 writes from two devices and the Mac reach the PTY in arrival order', async () => {
    await start()
    const a = await connect({ cookie: await paired() })
    const b = await connect({ cookie: await paired() })
    const until = async (n: number): Promise<void> => {
      for (let i = 0; i < 50 && writes.length < n; i++) await sleep(10)
    }
    a.send({ t: 'key', ptyId: 'p1', key: '1' })
    await until(1)
    deps().api.write('p1', 'mac')
    b.send({ t: 'key', ptyId: 'p1', key: '2' })
    await until(3)
    a.send({ t: 'key', ptyId: 'p1', key: '3' })
    await until(4)
    expect(writes.map((w) => w[1])).toEqual(['1', 'mac', '2', '3'])
  })

  it('RA-39 ws: the exit of a watched tab is announced and its patches stop', async () => {
    const s = await start()
    const a = await connect({ cookie: await paired() })
    a.send({ t: 'watch', ptyId: 'p1' })
    await a.next('term')
    const exit = a.next('exit')
    s.broadcast({ t: 'exit', ptyId: 'p1' })
    expect(await exit).toEqual({ t: 'exit', ptyId: 'p1' })
    mirror.write('p1', 'tarde demais')
    await sleep(250)
    expect(a.msgs.filter((m) => m.t === 'patch')).toEqual([])
  })

  it('RA-23 ws: revoking a device closes its sockets with 4401 and refuses its cookie', async () => {
    const s = await start()
    const cookie = await paired()
    const other = await connect({ cookie: await paired() })
    const a = await connect({ cookie })
    const id = devices.list().find((d) => cookie.includes(d.id))!.id
    expect(s.connected()).toEqual(new Set(devices.list().map((d) => d.id)))
    s.revoke(id)
    expect(await a.closed).toBe(4401)
    expect(devices.list().map((d) => d.id)).not.toContain(id)
    expect((await get(api('/api/state'), { headers: { Cookie: cookie } })).status).toBe(401)
    expect(other.ws.readyState).toBe(WebSocket.OPEN)
  })

  it('RA-47 ws: connect and disconnect are logged with the device id and IP', async () => {
    await start()
    const cookie = await paired()
    const id = devices.list()[0].id
    const a = await connect({ cookie })
    a.ws.close()
    await a.closed
    // Sockets of the previous test may still log their disconnect: keep this device's lines.
    const mine = (): string[] => logs.filter((l) => l.includes(id))
    for (let i = 0; i < 20 && mine().length < 3; i++) await sleep(10)
    expect(mine()).toEqual([`[remote] pair ${id} 127.0.0.1`, `[remote] connect ${id} 127.0.0.1`, `[remote] disconnect ${id} 127.0.0.1`])
  })

  it('RA-47 revoke: revoking is logged with the device id and the IP it is connected from', async () => {
    const s = await start()
    const cookie = await paired()
    const id = devices.list()[0].id
    const a = await connect({ cookie })
    s.revoke(id)
    await a.closed
    expect(logs).toContain(`[remote] revoke ${id} 127.0.0.1`)
    const idle = devices.add('iPad').id
    s.revoke(idle)
    expect(logs).toContain(`[remote] revoke ${idle} -`)
  })

  it('RA-03 server: close ends every device socket', async () => {
    const s = await start()
    const a = await connect({ cookie: await paired() })
    const t0 = Date.now()
    await s.close()
    server = null
    await a.closed
    expect(Date.now() - t0).toBeLessThan(1000)
  })
})
