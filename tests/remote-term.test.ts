import { describe, expect, it } from 'vitest'
import { type Line, applyPatch, colorCss, diffLines } from '../src/shared/remoteTerm'
import { THEMES } from '../src/shared/themes'

const L = (...texts: string[]): Line[] => texts.map((t) => [{ text: t }])

describe('terminal lines', () => {
  it('RA-31 colors: theme ANSI 0-15, the 256-color cube, grays and true color', () => {
    const ansi = THEMES[0].ansi
    expect(colorCss(1, ansi)).toBe(ansi[1])
    expect(colorCss(9, ansi)).toBe(ansi[9])
    expect(colorCss(16, ansi)).toBe('#000000')
    expect(colorCss(196, ansi)).toBe('#ff0000')
    expect(colorCss(21, ansi)).toBe('#0000ff')
    expect(colorCss(110, ansi)).toBe('#87afd7')
    expect(colorCss(232, ansi)).toBe('#080808')
    expect(colorCss(255, ansi)).toBe('#eeeeee')
    expect(colorCss('#12ab34', ansi)).toBe('#12ab34')
  })

  it('RA-32 a patch rebuilds the exact next lines', () => {
    const cases: [Line[], Line[]][] = [
      [L(), L('a')],
      [L('a', 'b'), L('a', 'b', 'c')],
      [L('a', 'b', 'c'), L('a', 'X', 'c')],
      [L('a', 'b', 'c', 'd'), L('c', 'd', 'e')],
      [L('a', 'b'), L('x', 'y', 'z')],
      [L('a', 'b', 'c'), L('a')],
      [L('a', 'b'), L()],
      [[[{ text: 'a', fg: 1 }]], [[{ text: 'a', fg: 2 }]]]
    ]
    for (const [prev, next] of cases) expect(applyPatch(prev, diffLines(prev, next))).toEqual(next)
  })

  it('RA-32 output at the end sends only the new lines', () => {
    const p = diffLines(L('a', 'b'), L('a', 'b', 'c'))
    expect(p).toEqual({ drop: 0, from: 2, lines: L('c'), total: 3 })
    expect(diffLines(L('a', 'b'), L('a', 'b'))).toEqual({ drop: 0, from: 2, lines: [], total: 2 })
  })

  it('RA-32 lines trimmed off the top are dropped, not resent', () => {
    const prev = L(...Array.from({ length: 100 }, (_, i) => 'l' + i))
    const next = [...prev.slice(3), ...L('n1', 'n2', 'n3')]
    const p = diffLines(prev, next)
    expect(p.drop).toBe(3)
    expect(p.lines).toEqual(L('n1', 'n2', 'n3'))
    expect(applyPatch(prev, p)).toEqual(next)
  })
})
