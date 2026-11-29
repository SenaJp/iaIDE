import { describe, expect, it } from 'vitest'
import {
  PROMPT_MAX,
  QUICK_KEYS,
  RECONNECTING,
  UNPAIRED,
  backoffMs,
  banner,
  connReducer,
  connStart,
  deviceName,
  keyBytes,
  promptBytes,
  promptCheck,
  type ConnState
} from '../src/shared/remote'

describe('input rules', () => {
  it('RA-34 prompt is a bracketed paste followed by Enter', () => {
    expect(promptBytes('oi')).toBe('\x1b[200~oi\x1b[201~\r')
    expect(promptBytes('linha 1\nlinha 2')).toBe('\x1b[200~linha 1\nlinha 2\x1b[201~\r')
  })

  it('RA-35 empty and over-long prompts cannot be sent', () => {
    expect(PROMPT_MAX).toBe(20000)
    expect(promptCheck('')).toEqual({ ok: false, message: null })
    expect(promptCheck('   \n ')).toEqual({ ok: false, message: null })
    expect(promptCheck('x'.repeat(20001))).toEqual({ ok: false, message: 'Prompt muito longo' })
    expect(promptCheck('x'.repeat(20000))).toEqual({ ok: true, message: null })
    expect(promptCheck('oi')).toEqual({ ok: true, message: null })
  })

  it('RA-36 each quick key writes its exact bytes', () => {
    const want: [string, string, string][] = [
      ['esc', 'Esc', '\x1b'],
      ['enter', 'Enter', '\r'],
      ['up', '↑', '\x1b[A'],
      ['down', '↓', '\x1b[B'],
      ['tab', 'Tab', '\t'],
      ['shift-tab', 'Shift+Tab', '\x1b[Z'],
      ['1', '1', '1'],
      ['2', '2', '2'],
      ['3', '3', '3'],
      ['ctrl-c', 'Ctrl+C', '\x03']
    ]
    expect(QUICK_KEYS.map((k) => [k.id, k.label, k.bytes])).toEqual(want)
    for (const [id, , bytes] of want) expect(keyBytes(id)).toBe(bytes)
    expect(keyBytes('rm -rf')).toBeNull()
    expect(keyBytes('')).toBeNull()
  })
})

describe('device name', () => {
  it('RA-15 device is named from its user agent', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'
    const ipadOld = 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Version/16.0 Mobile/15E148 Safari/604.1'
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15'
    expect(deviceName(iphone, 5)).toBe('iPhone')
    expect(deviceName(ipadOld, 5)).toBe('iPad')
    // iPadOS Safari reports itself as a Mac; touch points tell them apart.
    expect(deviceName(mac, 5)).toBe('iPad')
    expect(deviceName(mac, 0)).toBe('Aparelho')
    expect(deviceName('', 0)).toBe('Aparelho')
  })
})

describe('connection', () => {
  const closeN = (n: number): ConnState => {
    let s = connReducer(connStart, { type: 'open' })
    for (let i = 0; i < n; i++) s = connReducer(s, { type: 'close' })
    return s
  }

  it('RA-40 a drop shows the reconnect strip and retries at 1, 2, 4, 8, 16, then 30 s', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 20].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000])
    const one = closeN(1)
    expect(one.phase).toBe('reconnecting')
    expect(banner(one)).toBe(RECONNECTING)
    expect(RECONNECTING).toBe('Desconectado — reconectando…')
    expect(one.retryInMs).toBe(1000)
    expect(closeN(2).retryInMs).toBe(2000)
    expect(closeN(6).retryInMs).toBe(30000)
    expect(closeN(9).retryInMs).toBe(30000)
    expect(banner(connReducer(connStart, { type: 'open' }))).toBeNull()
  })

  it('RA-41 reconnecting hides the strip and asks for a reload', () => {
    const back = connReducer(closeN(3), { type: 'open' })
    expect(back.phase).toBe('online')
    expect(banner(back)).toBeNull()
    expect(back.reload).toBe(true)
    expect(back.retryInMs).toBeNull()
    // The first connection loads normally; it is not a reload.
    expect(connReducer(connStart, { type: 'open' }).reload).toBe(false)
    // After the retry succeeds, the backoff starts over.
    expect(connReducer(back, { type: 'close' }).retryInMs).toBe(1000)
  })

  it('RA-42 a 401 shows the unpaired screen and stops retrying', () => {
    expect(UNPAIRED).toBe('Aparelho não pareado. Escaneie o QR em Aparelhos no iaIDE.')
    const s = connReducer(closeN(2), { type: 'unauthorized' })
    expect(s.phase).toBe('unpaired')
    expect(s.retryInMs).toBeNull()
    expect(banner(s)).toBeNull()
    const after = connReducer(s, { type: 'close' })
    expect(after.phase).toBe('unpaired')
    expect(after.retryInMs).toBeNull()
    expect(connReducer(s, { type: 'open' }).phase).toBe('unpaired')
  })
})
