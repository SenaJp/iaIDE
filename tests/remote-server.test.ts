import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import tls from 'node:tls'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { RemoteCerts, type StoredCa, mobileconfig } from '../src/main/services/remote/certs'
import { DeviceStore } from '../src/main/services/remote/devices'
import { type OpenRequest, PortInUseError, RemoteServer, type RemoteServerDeps, type RemoteState } from '../src/main/services/remote/server'
import { PairingTokens } from '../src/main/services/remote/tokens'
import { PAIR_EXPIRED } from '../src/shared/remote'
import type { PtyInfo, SessionSummary } from '../src/shared/types'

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
