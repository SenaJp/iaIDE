import { Terminal } from '@xterm/headless'
import { describe, expect, it } from 'vitest'
import { TermMirror, reflow } from '../src/main/services/remote/mirror'
import { type Line, type Patch, applyPatch } from '../src/shared/remoteTerm'

const write = (t: Terminal, data: string): Promise<void> => new Promise((r) => t.write(data, r))
const text = (l: Line): string => l.map((s) => s.text).join('')

describe('reflow', () => {
  it('RA-31 reflow: rows the terminal wrapped become one logical line', async () => {
    const t = new Terminal({ cols: 10, rows: 5, allowProposedApi: true })
    await write(t, 'abcdefghijKLMNO\r\nsegunda')
    const lines = reflow(t.buffer.active)
    expect(lines.map(text)).toEqual(['abcdefghijKLMNO', 'segunda'])
  })

  it('RA-31 reflow: colors and styles become spans, trailing blanks and empty bottom rows go', async () => {
    const t = new Terminal({ cols: 40, rows: 6, allowProposedApi: true })
    await write(t, 'ok \x1b[31mred\x1b[0m \x1b[1;38;5;110mbold\x1b[0m \x1b[38;2;18;171;52mtrue\x1b[0m \x1b[7minv\x1b[0m   ')
    const lines = reflow(t.buffer.active)
    expect(lines).toEqual([
      [
        { text: 'ok ' },
        { text: 'red', fg: 1 },
        { text: ' ' },
        { text: 'bold', fg: 110, b: 1 },
        { text: ' ' },
        { text: 'true', fg: '#12ab34' },
        { text: ' ' },
        { text: 'inv', inv: 1 }
      ]
    ])
  })

  it('RA-31 reflow: wide characters are not doubled; blank lines in the middle stay', async () => {
    const t = new Terminal({ cols: 20, rows: 5, allowProposedApi: true })
    await write(t, '日本 ok\r\n\r\nfim')
    expect(reflow(t.buffer.active).map(text)).toEqual(['日本 ok', '', 'fim'])
  })
})

describe('mirror', () => {
  it('RA-31 mirror keeps at most the last 5000 lines', async () => {
    const m = new TermMirror()
    m.resize('p', 80, 10)
    m.write('p', Array.from({ length: 6000 }, (_, i) => 'linha ' + i).join('\r\n'))
    await m.flush('p')
    const lines = m.snapshot('p')
    expect(lines).toHaveLength(5000)
    expect(text(lines[4999])).toBe('linha 5999')
    expect(text(lines[0])).toBe('linha 1000')
  })

  it('RA-32 patch: a watcher gets new output as a patch within 300 ms that rebuilds the screen', async () => {
    const m = new TermMirror()
    m.resize('p', 40, 5)
    m.write('p', 'primeira\r\n')
    await m.flush('p')
    const got: { at: number; patch: Patch }[] = []
    const sub = m.subscribe('p', (patch) => got.push({ at: Date.now(), patch }))
    expect(sub.lines.map(text)).toEqual(['primeira'])
    const sent = Date.now()
    m.write('p', 'segunda')
    await new Promise((r) => setTimeout(r, 300))
    expect(got).toHaveLength(1)
    expect(got[0].at - sent).toBeLessThan(300)
    expect(applyPatch(sub.lines, got[0].patch).map(text)).toEqual(['primeira', 'segunda'])
    expect(applyPatch(sub.lines, got[0].patch)).toEqual(m.snapshot('p'))
    sub.off()
    m.write('p', '\r\nterceira')
    await new Promise((r) => setTimeout(r, 200))
    expect(got).toHaveLength(1)
  })

  it('RA-31 mirror: a watcher that leaves before the next patch and comes back sees the latest output', async () => {
    const m = new TermMirror()
    m.write('p', 'one\r\n')
    await m.flush('p')
    const a = m.subscribe('p', () => undefined)
    expect(a.lines.map(text)).toEqual(['one'])
    m.write('p', 'two')
    await m.flush('p')
    a.off()
    const b = m.subscribe('p', () => undefined)
    expect(b.lines.map(text)).toEqual(['one', 'two'])
    b.off()
    await new Promise((r) => setTimeout(r, 150))
    m.write('p', '\r\nthree')
    await m.flush('p')
    await new Promise((r) => setTimeout(r, 150))
    expect(m.subscribe('p', () => undefined).lines.map(text)).toEqual(['one', 'two', 'three'])
  })

  it('RA-32 patch: a burst of output within the throttle is one patch', async () => {
    const m = new TermMirror()
    const got: Patch[] = []
    const sub = m.subscribe('p', (p) => got.push(p))
    for (let i = 0; i < 20; i++) m.write('p', `l${i}\r\n`)
    await new Promise((r) => setTimeout(r, 250))
    expect(got).toHaveLength(1)
    expect(applyPatch(sub.lines, got[0]).map(text)).toEqual(Array.from({ length: 20 }, (_, i) => `l${i}`))
  })

  it('RA-31 mirror follows the Mac size: a resize reflows the copy', async () => {
    const m = new TermMirror()
    m.resize('p', 10, 4)
    m.write('p', 'abcdefghijklmnop')
    await m.flush('p')
    expect(m.snapshot('p').map(text)).toEqual(['abcdefghijklmnop'])
    m.resize('p', 30, 4)
    await m.flush('p')
    expect(m.snapshot('p').map(text)).toEqual(['abcdefghijklmnop'])
    m.drop('p')
    expect(m.snapshot('p')).toEqual([])
  })
})
