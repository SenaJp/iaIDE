import http from 'node:http'
import https from 'node:https'
import type { AddressInfo, Socket } from 'node:net'
import { WebSocket, WebSocketServer } from 'ws'
import { PAIR_EXPIRED, deviceName, keyBytes, promptBytes, promptCheck, recentToResume } from '@shared/remote'
import type { Patch } from '@shared/remoteTerm'
import type { LiveStatus, Project, PtyInfo, SessionSummary, TimelineItem, Worktree } from '@shared/types'
import type { Leaf } from './certs'
import type { DeviceStore } from './devices'
import type { TermMirror } from './mirror'
import type { PairingTokens } from './tokens'

export interface RemoteState {
  ptys: PtyInfo[]
  live: Record<string, LiveStatus>
  projects: Project[]
  worktrees: Record<string, Worktree[]>
  /** The Mac's theme, so the phone reads like its terminal. */
  theme: { ansi: string[]; ui: Record<string, string> }
}

export type OpenRequest = { mode: 'new'; cwd: string } | { mode: 'resume'; cwd: string; sessionId: string }

/** What the phone may do: the same functions the desktop's IPC handlers run. */
export interface RemoteApi {
  state(): Promise<RemoteState>
  timeline(sessionId: string): Promise<TimelineItem[]>
  sessions(): Promise<SessionSummary[]>
  /** Opens a chat as a Mac tab (without taking its focus). */
  open(req: OpenRequest): Promise<PtyInfo>
  write(ptyId: string, data: string): void
}

export interface StaticFile {
  body: Buffer
  type: string
}

export const COOKIE = 'iaide_device'
/** 400 days, the longest a browser keeps a cookie. */
const COOKIE_MAX_AGE = 34_560_000
const BODY_MAX = 64 * 1024
/** A 20000-character prompt is at most 80 KB of UTF-8. */
const WS_MAX = 256 * 1024
const HEARTBEAT_MS = 30_000

/** Server → phone messages besides terminal lines. */
export type RemoteEvent =
  | { t: 'ptys'; ptys: PtyInfo[] }
  | { t: 'live'; status: LiveStatus }
  | { t: 'index'; sessionIds: string[] }
  | { t: 'exit'; ptyId: string }

interface Client {
  ws: WebSocket
  deviceId: string
  ip: string
  alive: boolean
  watch: { ptyId: string; off: () => void } | null
}

export interface RemoteServerDeps {
  api: RemoteApi
  devices: DeviceStore
  tokens: PairingTokens
  mirror: Pick<TermMirror, 'subscribe'>
  /** A device connected or disconnected (the modal shows "Conectado agora"). */
  changed?: () => void
  /** Files of the phone client, by URL path and query; null = not one of them. */
  staticFile: (path: string) => Promise<StaticFile | null>
  /** The CA the setup page and the profile hand out. */
  ca: () => { certPem: string; fingerprint: string }
  /** iOS profile installing the CA (`mobileconfig`). */
  profile: () => string
  log: (line: string) => void
}

export interface ListenOptions {
  httpsPort: number
  httpPort: number
  host?: string
  leaf: Leaf
}

export class PortInUseError extends Error {
  constructor(readonly port: number) {
    super(`port ${port} in use`)
  }
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Plain-HTTP page that installs the CA; it carries no secret, so it is safe without TLS. */
export function setupPage(fingerprint: string): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>iaIDE · Instalar certificado</title>
<style>
body{font:16px/1.5 -apple-system,system-ui,sans-serif;margin:0;padding:24px max(16px,env(safe-area-inset-right)) 32px max(16px,env(safe-area-inset-left));background:#141a21;color:#d7dee6}
h1{font-size:20px;margin:0 0 16px}ol{padding-left:20px}li{margin:8px 0}code{font:13px ui-monospace,monospace;word-break:break-all;color:#f2b84b}
a.btn{display:block;text-align:center;margin:20px 0;padding:14px;border-radius:10px;background:#8ea2ff;color:#141a21;font-weight:600;text-decoration:none}
</style></head><body>
<h1>Instalar certificado do iaIDE</h1>
<p>Confira se esta impressão digital é igual à mostrada no Mac, em Aparelhos:</p>
<p><code>${esc(fingerprint)}</code></p>
<a class="btn" href="/ca.mobileconfig">Baixar certificado</a>
<ol>
<li>Ajustes › Geral › VPN e Gerenciamento de Dispositivos › instalar iaIDE Remote CA</li>
<li>Ajustes › Geral › Sobre › Ajustes de Confiança de Certificados › ativar iaIDE Remote CA</li>
<li>Volte ao Mac e escaneie o QR "2. Parear".</li>
</ol>
</body></html>
`
}

/** The two listeners of remote access: HTTPS for paired devices and HTTP that only installs the CA. */
export class RemoteServer {
  private https: https.Server | null = null
  private http: http.Server | null = null
  private sockets = new Set<Socket>()
  private wss: WebSocketServer | null = null
  private clients = new Set<Client>()
  private heartbeat: ReturnType<typeof setInterval> | null = null

  constructor(private d: RemoteServerDeps) {}

  /** Resolves with the bound ports; rejects with `PortInUseError` and leaves nothing open. */
  async listen(o: ListenOptions): Promise<{ httpsPort: number; httpPort: number }> {
    const host = o.host ?? '0.0.0.0'
    const secure = https.createServer({ key: o.leaf.keyPem, cert: o.leaf.certPem }, (req, res) => this.handleHttps(req, res))
    const plain = http.createServer((req, res) => this.handleSetup(req, res))
    for (const s of [secure, plain]) s.on('connection', (sock) => this.track(sock))
    try {
      await bind(secure, o.httpsPort, host)
      await bind(plain, o.httpPort, host)
    } catch (e) {
      await Promise.all([secure, plain].map(stop))
      throw e
    }
    this.https = secure
    this.http = plain
    this.wss = new WebSocketServer({ noServer: true, maxPayload: WS_MAX })
    secure.on('upgrade', (req, sock, head) => {
      if (new URL(req.url ?? '/', 'https://x').pathname !== '/ws') return void sock.destroy()
      this.wss!.handleUpgrade(req, sock, head, (ws) => this.accept(ws, req))
    })
    // Phones drop sockets silently when they sleep; a missed pong frees them.
    this.heartbeat = setInterval(() => {
      for (const c of this.clients) {
        if (!c.alive) c.ws.terminate()
        else {
          c.alive = false
          c.ws.ping()
        }
      }
    }, HEARTBEAT_MS)
    return { httpsPort: (secure.address() as AddressInfo).port, httpPort: (plain.address() as AddressInfo).port }
  }

  async close(): Promise<void> {
    if (this.heartbeat) clearInterval(this.heartbeat)
    this.heartbeat = null
    for (const c of [...this.clients]) c.ws.terminate()
    this.wss?.close()
    this.wss = null
    for (const s of this.sockets) s.destroy()
    this.sockets.clear()
    await Promise.all([this.https, this.http].filter((s): s is http.Server => !!s).map(stop))
    this.https = null
    this.http = null
  }

  private track(sock: Socket): void {
    this.sockets.add(sock)
    sock.on('close', () => this.sockets.delete(sock))
  }

  private handleSetup(req: http.IncomingMessage, res: http.ServerResponse): void {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    if (req.method === 'GET' && path === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(setupPage(this.d.ca().fingerprint))
      return
    }
    if (req.method === 'GET' && path === '/ca.mobileconfig') {
      res
        .writeHead(200, { 'Content-Type': 'application/x-apple-aspen-config', 'Content-Disposition': 'attachment; filename="iaide-remote-ca.mobileconfig"' })
        .end(this.d.profile())
      return
    }
    res.writeHead(404).end()
  }

  /** Devices with an open connection now. */
  connected(): Set<string> {
    return new Set([...this.clients].map((c) => c.deviceId))
  }

  broadcast(e: RemoteEvent): void {
    for (const c of this.clients) {
      if (e.t === 'exit' && c.watch?.ptyId === e.ptyId) this.unwatch(c)
      send(c.ws, e)
    }
  }

  /** Closes a device's connections (revoked): it reads "Aparelho não pareado". */
  disconnect(deviceId: string): void {
    for (const c of this.clients) if (c.deviceId === deviceId) c.ws.close(4401, 'unpaired')
  }

  /** Unpairs a device: its cookie stops working and its open connections close at once. */
  revoke(deviceId: string): void {
    const ip = [...this.clients].find((c) => c.deviceId === deviceId)?.ip ?? '-'
    this.d.devices.revoke(deviceId)
    this.disconnect(deviceId)
    this.d.log(`[remote] revoke ${deviceId} ${ip}`)
  }

  private accept(ws: WebSocket, req: http.IncomingMessage): void {
    // Only the page this server served may open the socket: a cookie alone also rides along from other sites.
    if (req.headers.origin !== `https://${req.headers.host}`) return void ws.close(4403, 'origin')
    const device = this.device(req)
    if (!device) return void ws.close(4401, 'unpaired')
    const c: Client = { ws, deviceId: device.id, ip: remoteIp(req), alive: true, watch: null }
    this.clients.add(c)
    this.d.log(`[remote] connect ${c.deviceId} ${c.ip}`)
    this.d.changed?.()
    ws.on('pong', () => (c.alive = true))
    ws.on('message', (raw) => this.message(c, String(raw)))
    ws.on('close', () => {
      this.unwatch(c)
      this.clients.delete(c)
      this.d.log(`[remote] disconnect ${c.deviceId} ${c.ip}`)
      this.d.changed?.()
    })
  }

  /** Writes go to the PTY as they arrive; nothing here ever sizes the PTY. */
  private message(c: Client, raw: string): void {
    let m: Record<string, unknown>
    try {
      m = JSON.parse(raw)
    } catch {
      return
    }
    const ptyId = typeof m.ptyId === 'string' ? m.ptyId : null
    if (m.t === 'unwatch') return this.unwatch(c)
    if (!ptyId) return
    if (m.t === 'watch') return void this.watch(c, ptyId)
    if (m.t === 'prompt' && typeof m.text === 'string' && promptCheck(m.text).ok) return this.d.api.write(ptyId, promptBytes(m.text))
    if (m.t === 'key' && typeof m.key === 'string') {
      const bytes = keyBytes(m.key)
      if (bytes !== null) this.d.api.write(ptyId, bytes)
    }
  }

  private async watch(c: Client, ptyId: string): Promise<void> {
    if (!(await this.d.api.state()).ptys.some((p) => p.ptyId === ptyId)) return
    this.unwatch(c)
    const sub = this.d.mirror.subscribe(ptyId, (patch: Patch) => send(c.ws, { t: 'patch', ptyId, patch }))
    c.watch = { ptyId, off: sub.off }
    send(c.ws, { t: 'term', ptyId, lines: sub.lines })
  }

  private unwatch(c: Client): void {
    c.watch?.off()
    c.watch = null
  }

  /** Swaps the certificate for new connections (the Mac's addresses changed). */
  setLeaf(leaf: Leaf): void {
    this.https?.setSecureContext({ key: leaf.keyPem, cert: leaf.certPem })
  }

  private handleHttps(req: http.IncomingMessage, res: http.ServerResponse): void {
    this.route(req, res).catch((e) => {
      this.d.log(`[remote] error ${req.method} ${req.url}: ${(e as Error).message}`)
      if (!res.headersSent) json(res, 500, { error: 'internal' })
    })
  }

  private async route(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'https://x')
    const path = url.pathname
    if (!path.startsWith('/api/')) {
      const file = req.method === 'GET' ? await this.d.staticFile(path === '/' || path === '/pair' ? '/remote.html' : path + url.search) : null
      if (!file) return void res.writeHead(404).end()
      res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }).end(file.body)
      return
    }
    if (path === '/api/pair' && req.method === 'POST') return this.pair(req, res)
    const device = this.device(req)
    if (!device) return json(res, 401, { error: 'unpaired' })
    if (path === '/api/state' && req.method === 'GET') return json(res, 200, await this.d.api.state())
    if (path.startsWith('/api/timeline/') && req.method === 'GET') return json(res, 200, await this.d.api.timeline(decodeURIComponent(path.slice('/api/timeline/'.length))))
    if (path === '/api/recent' && req.method === 'GET') {
      const [sessions, state] = await Promise.all([this.d.api.sessions(), this.d.api.state()])
      return json(res, 200, recentToResume(sessions, state.ptys.flatMap((p) => (p.sessionId ? [p.sessionId] : []))))
    }
    if (path === '/api/open' && req.method === 'POST') return this.open(req, res)
    json(res, 404, { error: 'not found' })
  }

  private async pair(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const body = await readJson(req)
    const ip = remoteIp(req)
    const token = typeof body?.token === 'string' ? body.token : ''
    const verdict = this.d.tokens.consume(token, ip)
    if (verdict === 'limited') return json(res, 429, { error: PAIR_EXPIRED })
    if (verdict === 'invalid') return json(res, 403, { error: PAIR_EXPIRED })
    const name = deviceName(String(req.headers['user-agent'] ?? ''), typeof body?.touch === 'number' ? body.touch : 0)
    const { id, cookie } = this.d.devices.add(name)
    this.d.log(`[remote] pair ${id} ${ip}`)
    res.setHeader('Set-Cookie', `${COOKIE}=${cookie}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${COOKIE_MAX_AGE}`)
    json(res, 200, { name })
  }

  /** Only folders the Mac already lists, and only chats it knows: the phone picks, it does not type paths. */
  private async open(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const body = await readJson(req)
    if (body?.mode === 'new') {
      const state = await this.d.api.state()
      const folders = [...state.projects.map((p) => p.repoPath), ...Object.values(state.worktrees).flat().map((w) => w.path)]
      if (typeof body.cwd !== 'string' || !folders.includes(body.cwd)) return json(res, 400, { error: 'unknown folder' })
      return json(res, 200, await this.d.api.open({ mode: 'new', cwd: body.cwd }))
    }
    if (body?.mode === 'resume') {
      const s = (await this.d.api.sessions()).find((x) => x.id === body.sessionId)
      if (!s) return json(res, 400, { error: 'unknown chat' })
      return json(res, 200, await this.d.api.open({ mode: 'resume', cwd: s.cwd, sessionId: s.id }))
    }
    json(res, 400, { error: 'bad request' })
  }

  protected device(req: http.IncomingMessage): ReturnType<DeviceStore['verify']> {
    const cookie = cookieOf(req.headers.cookie)
    return cookie ? this.d.devices.verify(cookie) : null
  }
}

export function cookieOf(header: string | undefined): string | null {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === COOKIE) return v.join('=') || null
  }
  return null
}

function send(ws: WebSocket, msg: unknown): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
}

export const remoteIp = (req: http.IncomingMessage): string => (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '')

function json(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body))
}

/** Parsed JSON object of a request body; null when it is not one or exceeds 64 KB. */
function readJson(req: http.IncomingMessage): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    let body = ''
    req.setEncoding('utf8')
    req.on('data', (c) => {
      body += c
      if (body.length > BODY_MAX) {
        resolve(null)
        req.destroy()
      }
    })
    req.on('end', () => {
      try {
        const v = JSON.parse(body)
        resolve(v && typeof v === 'object' && !Array.isArray(v) ? v : null)
      } catch {
        resolve(null)
      }
    })
    req.on('error', () => resolve(null))
  })
}

function bind(s: http.Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (e: NodeJS.ErrnoException): void => reject(e.code === 'EADDRINUSE' ? new PortInUseError(port) : e)
    s.once('error', onError)
    s.listen(port, host, () => {
      s.off('error', onError)
      resolve()
    })
  })
}

function stop(s: http.Server): Promise<void> {
  return new Promise((resolve) => (s.listening ? s.close(() => resolve()) : resolve()))
}
