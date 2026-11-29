import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { RemoteCerts, type StoredCa, mobileconfig } from '../src/main/services/remote/certs'
import { PortInUseError, RemoteServer, type RemoteServerDeps } from '../src/main/services/remote/server'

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

const logs: string[] = []
const deps = (over: Partial<RemoteServerDeps> = {}): RemoteServerDeps => ({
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
