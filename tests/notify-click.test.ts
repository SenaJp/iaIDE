import { describe, expect, it } from 'vitest'
import { type ChatTarget, type ClickWindow, openFromNotification } from '../src/main/services/notifyClick'

const target: ChatTarget = { sessionId: 's1', cwd: '/repo/wt' }

function fakeWindow(opts: { destroyed?: boolean; minimized?: boolean } = {}): ClickWindow & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    isDestroyed: () => opts.destroyed ?? false,
    isMinimized: () => opts.minimized ?? false,
    restore: () => calls.push('restore'),
    show: () => calls.push('show'),
    focus: () => calls.push('focus')
  }
}

function run(win: ClickWindow | null): { sent: ChatTarget[]; pending: ChatTarget[]; created: number } {
  const r = { sent: [] as ChatTarget[], pending: [] as ChatTarget[], created: 0 }
  openFromNotification(target, {
    win: () => win,
    createWindow: () => r.created++,
    send: (t) => r.sent.push(t),
    setPending: (t) => r.pending.push(t)
  })
  return r
}

describe('openFromNotification', () => {
  it('click brings the window forward on the chat', () => {
    const w = fakeWindow({ minimized: true })
    const r = run(w)
    expect(w.calls).toEqual(['restore', 'show', 'focus'])
    expect(r.sent).toEqual([target])
    expect(r.created).toBe(0)
    expect(r.pending).toEqual([])
  })

  it('click with the window closed opens a new one on the chat', () => {
    for (const w of [null, fakeWindow({ destroyed: true })]) {
      const r = run(w)
      expect(r.created).toBe(1)
      expect(r.pending).toEqual([target])
      expect(r.sent).toEqual([])
    }
  })
})
