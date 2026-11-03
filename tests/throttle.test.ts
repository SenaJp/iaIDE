import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { leadingThrottle } from '../src/shared/throttle'

describe('leadingThrottle', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('runs at once on the first event, then at most once per window', () => {
    const fn = vi.fn()
    const trigger = leadingThrottle(fn, 800)
    trigger()
    expect(fn).toHaveBeenCalledTimes(1)
    trigger()
    trigger()
    expect(fn).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(800)
    expect(fn).toHaveBeenCalledTimes(2) // trailing run for the events inside the window
    vi.advanceTimersByTime(800)
    expect(fn).toHaveBeenCalledTimes(2)
    trigger()
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('no trailing run when nothing arrived inside the window', () => {
    const fn = vi.fn()
    const trigger = leadingThrottle(fn, 800)
    trigger()
    vi.advanceTimersByTime(2000)
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
