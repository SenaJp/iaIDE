import { describe, expect, it } from 'vitest'
import { PairingTokens } from '../src/main/services/remote/tokens'

const MIN = 60_000

const make = (): { t: PairingTokens; clock: { now: number } } => {
  const clock = { now: 1_000_000 }
  return { t: new PairingTokens({ now: () => clock.now }), clock }
}

describe('pairing tokens', () => {
  it('RA-14 a token is 32 random bytes in base64url, valid for 5 minutes', () => {
    const { t, clock } = make()
    const a = t.current()
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(Buffer.from(a.token, 'base64url')).toHaveLength(32)
    expect(a.expiresAt).toBe(clock.now + 5 * MIN)
    clock.now += 5 * MIN - 1
    expect(t.current().token).toBe(a.token)
    clock.now += 1
    const b = t.current()
    expect(b.token).not.toBe(a.token)
    expect(b.expiresAt).toBe(clock.now + 5 * MIN)
  })

  it('RA-14 a token works once, then a new one takes its place', () => {
    const { t } = make()
    const a = t.current().token
    expect(t.consume(a, '10.0.0.2')).toBe('ok')
    expect(t.consume(a, '10.0.0.2')).toBe('invalid')
    expect(t.current().token).not.toBe(a)
  })

  it('RA-16 an expired, wrong or empty token is invalid', () => {
    const { t, clock } = make()
    const a = t.current().token
    expect(t.consume('x'.repeat(43), '10.0.0.2')).toBe('invalid')
    expect(t.consume('', '10.0.0.2')).toBe('invalid')
    clock.now += 5 * MIN
    expect(t.consume(a, '10.0.0.3')).toBe('invalid')
  })

  it('RA-17 more than 5 invalid tries from one IP in 60 s are limited until the window ends', () => {
    const { t, clock } = make()
    for (let i = 0; i < 5; i++) expect(t.consume('bad', '10.0.0.9')).toBe('invalid')
    expect(t.consume('bad', '10.0.0.9')).toBe('limited')
    // Limited even with the right token: guessing must stop, not just fail.
    expect(t.consume(t.current().token, '10.0.0.9')).toBe('limited')
    // Another IP is not affected.
    expect(t.consume(t.current().token, '10.0.0.8')).toBe('ok')
    clock.now += MIN - 1
    expect(t.consume('bad', '10.0.0.9')).toBe('limited')
    clock.now += 1
    expect(t.consume(t.current().token, '10.0.0.9')).toBe('ok')
  })

  it('RA-17 the window slides: 5 invalid tries inside any 60 s limit the IP, even across a minute mark', () => {
    const { t, clock } = make()
    const verdicts: string[] = []
    verdicts.push(t.consume('bad', '10.0.0.7'))
    clock.now += 59_000
    for (let i = 0; i < 4; i++) verdicts.push(t.consume('bad', '10.0.0.7'))
    clock.now += 1_000
    // The first miss is now 60 s old: 4 remain in the window, one more try counts, then the IP is limited.
    for (let i = 0; i < 5; i++) verdicts.push(t.consume('bad', '10.0.0.7'))
    expect(verdicts).toEqual(['invalid', 'invalid', 'invalid', 'invalid', 'invalid', 'invalid', 'limited', 'limited', 'limited', 'limited'])
    // Limited until the oldest of the 5 recent misses (at 59 s) is 60 s old.
    clock.now += 58_999
    expect(t.consume(t.current().token, '10.0.0.7')).toBe('limited')
    clock.now += 1
    expect(t.consume(t.current().token, '10.0.0.7')).toBe('ok')
  })
})
