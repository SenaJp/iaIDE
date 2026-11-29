import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { DeviceStore } from '../src/main/services/remote/devices'

let tmp: string
let dbFile: string
let db: Db
let now = 1000

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-remote-')))
  dbFile = path.join(tmp, 'index.db')
  db = openDb(dbFile)
  now = 1000
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

const store = (): DeviceStore => new DeviceStore(db, () => now)

describe('device store', () => {
  it('RA-18 only the SHA-256 of the device secret is stored', () => {
    const { id, cookie } = store().add('iPhone')
    const [cid, secret] = cookie.split('.')
    expect(cid).toBe(id)
    expect(Buffer.from(secret, 'base64url')).toHaveLength(32)
    const rows = db.prepare('SELECT * FROM remote_devices').all() as Record<string, unknown>[]
    expect(rows).toHaveLength(1)
    expect(rows[0].secret_hash).toBe(createHash('sha256').update(secret).digest('hex'))
    expect(JSON.stringify(rows)).not.toContain(secret)
  })

  it('RA-24 a paired cookie is still valid after the app restarts', () => {
    const { id, cookie } = store().add('iPad')
    db.close()
    db = openDb(dbFile)
    now = 5000
    const d = store().verify(cookie)
    expect(d).toEqual({ id, name: 'iPad', createdAt: 1000, lastSeen: 5000 })
    expect(store().list()).toEqual([{ id, name: 'iPad', createdAt: 1000, lastSeen: 5000 }])
  })

  it('RA-19 device: a wrong, malformed or unknown cookie is refused', () => {
    const { id, cookie } = store().add('iPhone')
    const secret = cookie.split('.')[1]
    expect(store().verify(`${id}.${'A'.repeat(43)}`)).toBeNull()
    expect(store().verify(`nope.${secret}`)).toBeNull()
    expect(store().verify(secret)).toBeNull()
    expect(store().verify('')).toBeNull()
    expect(store().verify(`${id}.`)).toBeNull()
    expect(store().list()[0].lastSeen).toBeNull()
  })

  it('RA-23 a revoked device is gone and its cookie refused', () => {
    const a = store().add('iPhone')
    now = 2000
    const b = store().add('iPad')
    expect(store().list().map((d) => d.name)).toEqual(['iPad', 'iPhone'])
    store().revoke(a.id)
    expect(store().list().map((d) => d.id)).toEqual([b.id])
    expect(store().verify(a.cookie)).toBeNull()
    expect(store().verify(b.cookie)).not.toBeNull()
  })
})
