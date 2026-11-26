import { describe, expect, it } from 'vitest'
import { HeldItems } from '../src/main/services/heldItems'

describe('HeldItems', () => {
  it('items made before the window loads reach it once it does', () => {
    const sent: string[] = []
    const held = new HeldItems<string>((x) => sent.push(x), 50)
    // App start: the sweep runs before any window exists.
    held.push('a')
    held.push('b')
    expect(sent).toEqual([])
    // The renderer has loaded and listens: it takes what was held, oldest first, exactly once.
    expect(held.take()).toEqual(['a', 'b'])
    expect(held.take()).toEqual([])
    // Later items go straight to the window.
    held.push('c')
    expect(sent).toEqual(['c'])
  })

  it('a closed window holds items again until the next one loads', () => {
    const sent: string[] = []
    const held = new HeldItems<string>((x) => sent.push(x), 50)
    held.take()
    held.hold()
    held.push('timer')
    expect(sent).toEqual([])
    expect(held.take()).toEqual(['timer'])
  })

  it('keeps only the newest items while nobody takes them', () => {
    const held = new HeldItems<number>(() => undefined, 3)
    for (let i = 1; i <= 5; i++) held.push(i)
    expect(held.take()).toEqual([3, 4, 5])
  })
})
