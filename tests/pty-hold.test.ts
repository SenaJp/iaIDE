import { describe, expect, it } from 'vitest'
import { PtyHold } from '../src/main/services/ptyHold'

function setup(max?: number): { hold: PtyHold; sent: [string, string][] } {
  const sent: [string, string][] = []
  return { hold: new PtyHold((id, d) => sent.push([id, d]), max), sent }
}

describe('pty hold', () => {
  it('held output: what a PTY printed with no window listening comes back in order on take', () => {
    const { hold, sent } = setup()
    hold.push('a', 'Relatório ')
    hold.push('b', 'outro')
    hold.push('a', 'do dia')
    expect(sent).toEqual([])
    expect(hold.take()).toEqual({ a: 'Relatório do dia', b: 'outro' })
  })

  it('after take, output goes straight to the window and nothing is held twice', () => {
    const { hold, sent } = setup()
    hold.push('a', 'antes')
    hold.take()
    hold.push('a', 'depois')
    expect(sent).toEqual([['a', 'depois']])
    expect(hold.take()).toEqual({})
  })

  it('hold goes back to holding (window closed or reloading)', () => {
    const { hold, sent } = setup()
    hold.take()
    hold.hold()
    hold.push('a', 'fechada')
    expect(sent).toEqual([])
    expect(hold.take()).toEqual({ a: 'fechada' })
  })

  it('keeps only the newest max characters of a PTY', () => {
    const { hold } = setup(5)
    hold.push('a', 'abc')
    hold.push('a', 'defg')
    expect(hold.take()).toEqual({ a: 'cdefg' })
  })

  it('drop forgets an exited PTY', () => {
    const { hold } = setup()
    hold.push('a', 'x')
    hold.push('b', 'y')
    hold.drop('a')
    expect(hold.take()).toEqual({ b: 'y' })
  })
})
