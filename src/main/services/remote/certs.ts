import { X509Certificate, createHash, generateKeyPairSync, randomBytes } from 'node:crypto'
import type { NetworkInterfaceInfo } from 'node:os'
import forge from 'node-forge'

const DAY = 86_400_000
export const CA_NAME = 'iaIDE Remote CA'

/** IPv4 addresses a phone can reach: no loopback, no link-local; `en0` (Wi-Fi/Ethernet) first. */
export function lanAddresses(ifaces: NodeJS.Dict<NetworkInterfaceInfo[]>): string[] {
  const names = Object.keys(ifaces).sort((a, b) => Number(b === 'en0') - Number(a === 'en0'))
  const out: string[] = []
  for (const name of names)
    for (const i of ifaces[name] ?? []) if (i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.') && !out.includes(i.address)) out.push(i.address)
  return out
}

export interface StoredCa {
  certPem: string
  /** PKCS#1 PEM sealed by the OS keychain (Electron `safeStorage`), base64. */
  keySealed: string
}

export interface Leaf {
  certPem: string
  keyPem: string
}

function rsaKeys(): { keyPem: string; key: forge.pki.rsa.PrivateKey; pub: forge.pki.rsa.PublicKey } {
  // Native generation; forge only signs (generating 2048-bit keys in pure JS takes seconds).
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
  const key = forge.pki.privateKeyFromPem(privateKey)
  return { keyPem: privateKey, key, pub: forge.pki.setRsaPublicKey(key.n, key.e) }
}

function newCert(pub: forge.pki.rsa.PublicKey, from: number, days: number): forge.pki.Certificate {
  const c = forge.pki.createCertificate()
  c.publicKey = pub
  // DER integer: positive (high bit clear) and minimal (no leading zero byte), or parsers reject the certificate.
  const serial = randomBytes(16)
  serial[0] = (serial[0] & 0x7f) | 0x40
  c.serialNumber = serial.toString('hex')
  c.validity.notBefore = new Date(from)
  c.validity.notAfter = new Date(from + days * DAY)
  return c
}

/** The CA a device trusts once, and the server certificate it signs for the Mac's current addresses. */
export class RemoteCerts {
  private caCache: { certPem: string; fingerprint: string; cert: forge.pki.Certificate; key: forge.pki.rsa.PrivateKey } | null = null
  private leafCache: { set: string; leaf: Leaf } | null = null

  constructor(
    private o: {
      load: () => StoredCa | null
      save: (ca: StoredCa) => void
      seal: (plain: string) => string
      unseal: (sealed: string) => string
      now: () => number
      hostname: string
    }
  ) {}

  ca(): { certPem: string; fingerprint: string } {
    if (!this.caCache) {
      const stored = this.o.load()
      if (stored) {
        this.caCache = this.cache(stored.certPem, forge.pki.privateKeyFromPem(this.o.unseal(stored.keySealed)))
      } else {
        const { keyPem, key, pub } = rsaKeys()
        const c = newCert(pub, this.o.now(), 3650)
        const name = [{ name: 'commonName', value: CA_NAME }, { name: 'organizationName', value: 'iaIDE' }]
        c.setSubject(name)
        c.setIssuer(name)
        c.setExtensions([
          { name: 'basicConstraints', cA: true, critical: true },
          { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
          { name: 'subjectKeyIdentifier' }
        ])
        c.sign(key, forge.md.sha256.create())
        const certPem = forge.pki.certificateToPem(c)
        this.o.save({ certPem, keySealed: this.o.seal(keyPem) })
        this.caCache = this.cache(certPem, key)
      }
    }
    return { certPem: this.caCache.certPem, fingerprint: this.caCache.fingerprint }
  }

  /** Server certificate for these addresses; the same set (in any order) returns the same leaf. */
  leaf(addresses: string[]): Leaf {
    const set = [...addresses].sort().join(',')
    if (this.leafCache?.set === set) return this.leafCache.leaf
    this.ca()
    const ca = this.caCache!
    const { keyPem, pub } = rsaKeys()
    const c = newCert(pub, this.o.now(), 397)
    c.setSubject([{ name: 'commonName', value: `${this.o.hostname}.local` }])
    c.setIssuer(ca.cert.subject.attributes)
    c.setExtensions([
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames: [...addresses.map((ip) => ({ type: 7, ip })), { type: 2, value: `${this.o.hostname}.local` }] },
      { name: 'authorityKeyIdentifier', keyIdentifier: ca.cert.generateSubjectKeyIdentifier().getBytes() }
    ])
    c.sign(ca.key, forge.md.sha256.create())
    const leaf = { certPem: forge.pki.certificateToPem(c), keyPem }
    this.leafCache = { set, leaf }
    return leaf
  }

  private cache(certPem: string, key: forge.pki.rsa.PrivateKey): NonNullable<RemoteCerts['caCache']> {
    return { certPem, key, cert: forge.pki.certificateFromPem(certPem), fingerprint: new X509Certificate(certPem).fingerprint256 }
  }
}

const uuidFrom = (seed: string): string => {
  const h = createHash('sha256').update(seed).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`.toUpperCase()
}

/** iOS configuration profile installing the CA as a root; ids derive from the CA so a reinstall replaces it. */
export function mobileconfig(caPem: string): string {
  const der = new X509Certificate(caPem).raw.toString('base64')
  const lines = der.match(/.{1,52}/g)!.join('\n        ')
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadCertificateFileName</key>
      <string>iaide-remote-ca.cer</string>
      <key>PayloadContent</key>
      <data>
        ${lines}
      </data>
      <key>PayloadDisplayName</key>
      <string>${CA_NAME}</string>
      <key>PayloadIdentifier</key>
      <string>com.iaide.remote.ca</string>
      <key>PayloadType</key>
      <string>com.apple.security.root</string>
      <key>PayloadUUID</key>
      <string>${uuidFrom('cert:' + der)}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>${CA_NAME}</string>
  <key>PayloadIdentifier</key>
  <string>com.iaide.remote</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${uuidFrom('profile:' + der)}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`
}
