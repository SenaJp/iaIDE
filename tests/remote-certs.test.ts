import { X509Certificate } from 'node:crypto'
import https from 'node:https'
import type { AddressInfo } from 'node:net'
import type { NetworkInterfaceInfo } from 'node:os'
import forge from 'node-forge'
import { describe, expect, it, vi } from 'vitest'
import { CA_PERMITTED, RemoteCerts, type StoredCa, lanAddresses, mobileconfig } from '../src/main/services/remote/certs'

// RSA keys are generated here: a loaded machine (the whole suite in parallel) needs more than the 5 s default.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 })

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 29, 12, 0, 0)

const iface = (address: string, family: 'IPv4' | 'IPv6' = 'IPv4', internal = false): NetworkInterfaceInfo =>
  ({ address, family, internal, netmask: '', mac: '', cidr: null }) as NetworkInterfaceInfo

const fakeStore = (): { store: { load: () => StoredCa | null; save: (c: StoredCa) => void }; saved: StoredCa[] } => {
  const saved: StoredCa[] = []
  return { saved, store: { load: () => saved.at(-1) ?? null, save: (c) => void saved.push(c) } }
}
const seal = (s: string): string => Buffer.from('sealed:' + s).toString('base64')
const unseal = (s: string): string => Buffer.from(s, 'base64').toString().replace(/^sealed:/, '')

const certs = (store = fakeStore().store): RemoteCerts => new RemoteCerts({ ...store, seal, unseal, now: () => NOW, hostname: 'macbook' })

describe('addresses', () => {
  it('RA-12 addresses: IPv4 only, no loopback nor link-local, en0 first', () => {
    const list = lanAddresses({
      lo0: [iface('127.0.0.1', 'IPv4', true), iface('::1', 'IPv6', true)],
      utun4: [iface('100.101.5.6')],
      en0: [iface('fe80::1', 'IPv6'), iface('192.168.0.10')],
      bridge0: [iface('169.254.3.4')]
    })
    expect(list).toEqual(['192.168.0.10', '100.101.5.6'])
    expect(lanAddresses({})).toEqual([])
  })
})

describe('certificates', () => {
  it('RA-07 the CA is created once, valid 10 years, and its key is saved only sealed', () => {
    const { store, saved } = fakeStore()
    const a = certs(store).ca()
    expect(saved).toHaveLength(1)
    expect(saved[0].keySealed).toBe(seal(unseal(saved[0].keySealed)))
    expect(JSON.stringify(saved)).not.toContain('PRIVATE KEY')
    const x = new X509Certificate(a.certPem)
    expect(x.ca).toBe(true)
    expect(x.subject).toContain('CN=iaIDE Remote CA')
    expect(new Date(x.validTo).getTime() - new Date(x.validFrom).getTime()).toBe(3650 * DAY)
    expect(a.fingerprint).toBe(x.fingerprint256)
    // A second start reads the same CA back instead of creating another.
    const b = certs(store).ca()
    expect(b.fingerprint).toBe(a.fingerprint)
    expect(saved).toHaveLength(1)
  })

  it('RA-05 the leaf is RSA 2048, SHA-256, serverAuth, 397 days, SAN = addresses + hostname.local, signed by the CA', () => {
    const c = certs()
    const ca = new X509Certificate(c.ca().certPem)
    const leaf = c.leaf(['192.168.0.10', '100.101.5.6'])
    const x = new X509Certificate(leaf.certPem)
    expect(x.verify(ca.publicKey)).toBe(true)
    expect(x.issuer).toBe(ca.subject)
    expect(x.ca).toBe(false)
    expect(x.subjectAltName).toBe('IP Address:192.168.0.10, IP Address:100.101.5.6, DNS:macbook.local')
    expect(x.keyUsage).toEqual(['1.3.6.1.5.5.7.3.1'])
    expect(x.publicKey.asymmetricKeyDetails?.modulusLength).toBe(2048)
    expect(forge.pki.certificateFromPem(leaf.certPem).siginfo.algorithmOid).toBe(forge.pki.oids.sha256WithRSAEncryption)
    expect(new Date(x.validTo).getTime() - new Date(x.validFrom).getTime()).toBe(397 * DAY)
    expect(leaf.keyPem).toContain('PRIVATE KEY')
  })

  it('RA-06 a new address set gets a new leaf from the same CA; the same set reuses it', () => {
    const c = certs()
    const ca = new X509Certificate(c.ca().certPem)
    const a = c.leaf(['192.168.0.10'])
    expect(c.leaf(['192.168.0.10'])).toBe(a)
    const b = c.leaf(['192.168.0.22', '100.101.5.6'])
    expect(b.certPem).not.toBe(a.certPem)
    expect(new X509Certificate(b.certPem).verify(ca.publicKey)).toBe(true)
    expect(new X509Certificate(b.certPem).subjectAltName).toBe('IP Address:192.168.0.22, IP Address:100.101.5.6, DNS:macbook.local')
    expect(c.leaf(['100.101.5.6', '192.168.0.22'])).toBe(b)
  })

  it('RA-13 profile: an iOS root-certificate payload named iaIDE Remote CA carrying the CA', () => {
    const c = certs()
    const ca = c.ca()
    const xml = mobileconfig(ca.certPem)
    const der = new X509Certificate(ca.certPem).raw.toString('base64')
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/)
    expect(xml).toContain('<key>PayloadType</key>\n      <string>com.apple.security.root</string>')
    expect(xml).toContain('<key>PayloadType</key>\n  <string>Configuration</string>')
    expect(xml).toContain('<string>iaIDE Remote CA</string>')
    expect(xml.replace(/\s/g, '')).toContain(`<data>${der}</data>`)
    // Same CA, same profile ids: installing again replaces instead of duplicating.
    expect(mobileconfig(ca.certPem)).toBe(xml)
  })
})

describe('serials', () => {
  it('RA-05 serials: every leaf parses, whatever random serial it drew', () => {
    const c = certs()
    for (let i = 0; i < 24; i++) {
      const x = new X509Certificate(c.leaf([`192.168.0.${i + 1}`]).certPem)
      expect(x.serialNumber).toMatch(/^[4-7][0-9A-F]{31}$/)
    }
  })
})

describe('ca scope', () => {
  const handshake = (c: RemoteCerts, ips: string[]): Promise<string> => {
    const leaf = c.leaf(ips)
    const server = https.createServer({ key: leaf.keyPem, cert: leaf.certPem }, (_q, r) => r.end('ok'))
    return new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as AddressInfo).port
        const req = https.request({ host: '127.0.0.1', port, ca: c.ca().certPem, checkServerIdentity: () => undefined }, (res) => {
          res.resume()
          res.on('end', () => server.close(() => resolve('ok')))
        })
        req.on('error', (e: NodeJS.ErrnoException) => server.close(() => resolve(`${e.code} ${e.message}`)))
        req.end()
      })
    })
  }

  it('RA-49 the CA carries critical name constraints: private IPv4 ranges and .local only', () => {
    expect(CA_PERMITTED).toEqual({ ipv4: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10', '127.0.0.0/8'], dns: ['local'] })
    const cert = forge.pki.certificateFromPem(certs().ca().certPem)
    const ext = (cert.extensions as { id: string; critical: boolean; value: string }[]).find((e) => e.id === '2.5.29.30')
    expect(ext?.critical).toBe(true)
    const subtrees = (forge.asn1.fromDer(ext!.value).value as forge.asn1.Asn1[])[0].value as forge.asn1.Asn1[]
    const names = subtrees.map((st) => {
      const gn = (st.value as forge.asn1.Asn1[])[0]
      const raw = gn.value as string
      if (gn.type === 2) return 'dns:' + raw
      const b = [...raw].map((ch) => ch.charCodeAt(0))
      const bits = b.slice(4).reduce((n, x) => n + x.toString(2).replace(/0/g, '').length, 0)
      return `ip:${b.slice(0, 4).join('.')}/${bits}`
    })
    expect(names).toEqual(['ip:10.0.0.0/8', 'ip:172.16.0.0/12', 'ip:192.168.0.0/16', 'ip:100.64.0.0/10', 'ip:127.0.0.0/8', 'dns:local'])
  })

  it('RA-49 a certificate the CA signs for a public address is refused by TLS; a private one is accepted', async () => {
    const c = certs()
    expect(await handshake(c, ['127.0.0.1', '192.168.0.10'])).toBe('ok')
    expect(await handshake(c, ['8.8.8.8'])).toContain('permitted subtree violation')
  })
})
