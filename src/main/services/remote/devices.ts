import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import type { Db } from '../../db'

export interface Device {
  id: string
  name: string
  createdAt: number
  lastSeen: number | null
}

interface Row {
  id: string
  name: string
  secret_hash: string
  created_at: number
  last_seen: number | null
}

const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex')
const toDevice = (r: Row): Device => ({ id: r.id, name: r.name, createdAt: r.created_at, lastSeen: r.last_seen })

/** Paired phones and tablets. The cookie is `<id>.<secret>`; only the secret's hash is kept. */
export class DeviceStore {
  constructor(
    private db: Db,
    private now: () => number = Date.now
  ) {}

  add(name: string): { id: string; cookie: string } {
    const id = randomUUID()
    const secret = randomBytes(32).toString('base64url')
    this.db.prepare('INSERT INTO remote_devices(id, name, secret_hash, created_at, last_seen) VALUES(?, ?, ?, ?, NULL)').run(id, name, sha256(secret), this.now())
    return { id, cookie: `${id}.${secret}` }
  }

  /** The device a cookie belongs to, marked as seen now; null when the cookie is not a live pairing. */
  verify(cookie: string): Device | null {
    const dot = cookie.indexOf('.')
    if (dot <= 0 || dot === cookie.length - 1) return null
    const row = this.db.prepare('SELECT * FROM remote_devices WHERE id = ?').get(cookie.slice(0, dot)) as Row | undefined
    if (!row) return null
    const got = Buffer.from(sha256(cookie.slice(dot + 1)), 'hex')
    if (!timingSafeEqual(got, Buffer.from(row.secret_hash, 'hex'))) return null
    const now = this.now()
    this.db.prepare('UPDATE remote_devices SET last_seen = ? WHERE id = ?').run(now, row.id)
    return toDevice({ ...row, last_seen: now })
  }

  /** Newest pairing first. */
  list(): Device[] {
    return (this.db.prepare('SELECT * FROM remote_devices ORDER BY created_at DESC').all() as unknown as Row[]).map(toDevice)
  }

  revoke(id: string): void {
    this.db.prepare('DELETE FROM remote_devices WHERE id = ?').run(id)
  }
}
