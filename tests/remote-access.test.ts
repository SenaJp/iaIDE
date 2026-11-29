import { X509Certificate } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import type { NetworkInterfaceInfo } from 'node:os'
import os from 'node:os'
import path from 'node:path'
import tls from 'node:tls'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { RemoteAccess } from '../src/main/services/remote/access'
import { RemoteCerts, type StoredCa, mobileconfig } from '../src/main/services/remote/certs'
import { DeviceStore } from '../src/main/services/remote/devices'
import { TermMirror } from '../src/main/services/remote/mirror'
import { RemoteServer } from '../src/main/services/remote/server'
import { PairingTokens } from '../src/main/services/remote/tokens'

// RSA keys are generated here: a loaded machine (the whole suite in parallel) needs more than the 5 s default.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 })

let stored: StoredCa | null = null
const certs = new RemoteCerts({ load: () => stored, save: (c) => (stored = c), seal: (s) => s, unseal: (s) => s, now: Date.now, hostname: 'macbook' })
let caPem: string
beforeAll(() => {
  caPem = certs.ca().certPem
})

let tmp: string
let db: Db
let server: RemoteServer
let access: RemoteAccess | null
let ifaces: NodeJS.Dict<NetworkInterfaceInfo[]>
let watch: { ms: number; fn: () => void; stopped: boolean } | null
let ports: { https: number; http: number }

const iface = (address: string): NetworkInterfaceInfo => ({ address, family: 'IPv4', internal: false, netmask: '', mac: '', cidr: null }) as NetworkInterfaceInfo

async function freePort(): Promise<number> {
  const s = net.createServer()
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r))
  const port = (s.address() as net.AddressInfo).port
  await new Promise<void>((r) => s.close(() => r()))
  return port
}

function open(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const c = net.connect(port, '127.0.0.1')
    c.once('connect', () => (c.destroy(), resolve(true)))
    c.once('error', () => resolve(false))
  })
}

function peerSan(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const c = tls.connect({ host: '127.0.0.1', port, ca: caPem, checkServerIdentity: () => undefined }, () => {
      resolve(new X509Certificate(c.getPeerX509Certificate()!.raw).subjectAltName ?? '')
      c.end()
    })
    c.on('error', reject)
  })
}

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-remote-acc-')))
  db = openDb(path.join(tmp, 'index.db'))
  server = new RemoteServer({
    api: { state: async () => ({ ptys: [], live: {}, projects: [], worktrees: {}, theme: { ansi: [], ui: {} } }), timeline: async () => [], sessions: async () => [], open: async () => { throw new Error('no') }, write: () => undefined },
    devices: new DeviceStore(db),
    tokens: new PairingTokens(),
    mirror: new TermMirror(),
    staticFile: async () => null,
    ca: () => certs.ca(),
    profile: () => mobileconfig(caPem),
    log: () => undefined
  })
  ifaces = { en0: [iface('192.168.0.10')] }
  watch = null
  ports = { https: await freePort(), http: await freePort() }
  access = new RemoteAccess({
    server,
    certs,
    interfaces: () => ifaces,
    ports,
    host: '127.0.0.1',
    every: (ms, fn) => {
      watch = { ms, fn, stopped: false }
      return () => (watch!.stopped = true)
    }
  })
})

afterEach(async () => {
  await access?.apply(false)
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('remote access', () => {
  it('RA-01 off opens no listener', async () => {
    expect(await access!.apply(false)).toEqual({ enabled: false, error: null, addresses: [] })
    expect(await open(ports.https)).toBe(false)
    expect(await open(ports.http)).toBe(false)
    expect(watch).toBeNull()
  })

  it('RA-02 on listens HTTPS and the setup HTTP on their ports', async () => {
    expect(await access!.apply(true)).toEqual({ enabled: true, error: null, addresses: ['192.168.0.10'] })
    expect(await peerSan(ports.https)).toBe('IP Address:192.168.0.10, DNS:macbook.local')
    const status = await new Promise<number>((r) => http.get(`http://127.0.0.1:${ports.http}/`, (res) => (res.resume(), r(res.statusCode!))))
    expect(status).toBe(200)
    // Turning on twice keeps one listener.
    expect((await access!.apply(true)).enabled).toBe(true)
  })

  it('RA-03 off closes both ports within 1 s and stops the address watch', async () => {
    await access!.apply(true)
    const t0 = Date.now()
    expect(await access!.apply(false)).toEqual({ enabled: false, error: null, addresses: [] })
    expect(Date.now() - t0).toBeLessThan(1000)
    expect(await open(ports.https)).toBe(false)
    expect(await open(ports.http)).toBe(false)
    expect(watch!.stopped).toBe(true)
  })

  it('RA-04 a busy port leaves access off with "Porta <n> em uso"', async () => {
    const blocker = net.createServer()
    await new Promise<void>((r) => blocker.listen(ports.https, '127.0.0.1', r))
    expect(await access!.apply(true)).toEqual({ enabled: false, error: `Porta ${ports.https} em uso`, addresses: [] })
    expect(await open(ports.http)).toBe(false)
    expect(watch).toBeNull()
    await new Promise<void>((r) => blocker.close(() => r()))
    // Once the port is free, turning on works and clears the error.
    expect(await access!.apply(true)).toMatchObject({ enabled: true, error: null })
  })

  it('RA-06 watch: every 30 s a changed address set swaps in a certificate covering it', async () => {
    await access!.apply(true)
    expect(watch!.ms).toBe(30_000)
    watch!.fn()
    expect(await peerSan(ports.https)).toBe('IP Address:192.168.0.10, DNS:macbook.local')
    ifaces = { en0: [iface('192.168.0.22')], utun4: [iface('100.101.5.6')] }
    watch!.fn()
    expect(access!.status().addresses).toEqual(['192.168.0.22', '100.101.5.6'])
    expect(await peerSan(ports.https)).toBe('IP Address:192.168.0.22, IP Address:100.101.5.6, DNS:macbook.local')
  })
})
