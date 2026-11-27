// Terminal output made while no window listens (app start, macOS window closed, reload): a scheduled task
// may run with the window closed, and its terminal must show what it printed once the window comes back.

export const HELD_MAX = 512 * 1024

/** Holds each PTY's output until the renderer takes it, then sends later output at once; `hold` goes back to holding. */
export class PtyHold {
  private held = new Map<string, string>()
  private live = false

  constructor(
    private readonly deliver: (ptyId: string, data: string) => void,
    private readonly max = HELD_MAX
  ) {}

  /** Sent at once while a loaded renderer listens; otherwise appended, keeping the newest `max` characters. */
  push(ptyId: string, data: string): void {
    if (this.live) return this.deliver(ptyId, data)
    const all = (this.held.get(ptyId) ?? '') + data
    this.held.set(ptyId, all.length > this.max ? all.slice(-this.max) : all)
  }

  /** The renderer listens now: each PTY's held output, in order, once. */
  take(): Record<string, string> {
    this.live = true
    const out = Object.fromEntries(this.held)
    this.held.clear()
    return out
  }

  /** The window closed or is (re)loading: nobody listens. */
  hold(): void {
    this.live = false
  }

  /** A PTY that exited: its held output has no terminal left to show it. */
  drop(ptyId: string): void {
    this.held.delete(ptyId)
  }
}
