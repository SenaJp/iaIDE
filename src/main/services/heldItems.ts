// Items main makes for a window that may not be listening yet (app start, macOS window closed).

/** Holds items until the renderer takes them, then sends later ones at once; `hold` goes back to holding. */
export class HeldItems<T> {
  private held: T[] = []
  private live = false

  constructor(
    private readonly deliver: (item: T) => void,
    private readonly max: number
  ) {}

  /** Sent at once while a loaded renderer listens; otherwise held, keeping the newest `max`. */
  push(item: T): void {
    if (this.live) this.deliver(item)
    else this.held = [...this.held, item].slice(-this.max)
  }

  /** The renderer listens now: what was held, oldest first, once. */
  take(): T[] {
    this.live = true
    const items = this.held
    this.held = []
    return items
  }

  /** The window closed or is (re)loading: nobody listens. */
  hold(): void {
    this.live = false
  }
}
