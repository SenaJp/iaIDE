import { randomBytes, timingSafeEqual } from 'node:crypto'

const TTL_MS = 5 * 60_000
const WINDOW_MS = 60_000
const MAX_INVALID = 5

/** The pairing token behind the QR: one at a time, single use, 5 minutes; guessing is throttled per IP. */
export class PairingTokens {
  private token = ''
  private expiresAt = 0
  private misses = new Map<string, { since: number; count: number }>()
  private now: () => number

  constructor(o: { now?: () => number } = {}) {
    this.now = o.now ?? Date.now
  }

  current(): { token: string; expiresAt: number } {
    if (this.now() >= this.expiresAt) this.rotate()
    return { token: this.token, expiresAt: this.expiresAt }
  }

  consume(token: string, ip: string): 'ok' | 'invalid' | 'limited' {
    const now = this.now()
    let miss = this.misses.get(ip)
    if (miss && now - miss.since >= WINDOW_MS) {
      this.misses.delete(ip)
      miss = undefined
    }
    if (miss && miss.count >= MAX_INVALID) return 'limited'
    if (now < this.expiresAt && same(token, this.token)) {
      this.rotate()
      return 'ok'
    }
    if (miss) miss.count++
    else this.misses.set(ip, { since: now, count: 1 })
    return 'invalid'
  }

  private rotate(): void {
    this.token = randomBytes(32).toString('base64url')
    this.expiresAt = this.now() + TTL_MS
  }
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}
