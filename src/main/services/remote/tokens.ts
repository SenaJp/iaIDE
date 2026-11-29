import { randomBytes, timingSafeEqual } from 'node:crypto'

const TTL_MS = 5 * 60_000
const WINDOW_MS = 60_000
const MAX_INVALID = 5

/** The pairing token behind the QR: one at a time, single use, 5 minutes; guessing is throttled per IP. */
export class PairingTokens {
  private token = ''
  private expiresAt = 0
  /** Invalid tries per IP, the last 60 s of them. */
  private misses = new Map<string, number[]>()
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
    // Sliding window: 5 misses within any 60 s block the IP until the oldest of them is 60 s old.
    const recent = (this.misses.get(ip) ?? []).filter((at) => now - at < WINDOW_MS)
    this.misses.set(ip, recent)
    if (recent.length >= MAX_INVALID) return 'limited'
    if (now < this.expiresAt && same(token, this.token)) {
      this.rotate()
      return 'ok'
    }
    recent.push(now)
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
