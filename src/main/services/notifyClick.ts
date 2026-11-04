// What clicking a desktop notification does: bring IAide forward on the chat it announced.
export interface ChatTarget {
  sessionId: string
  cwd: string
}

export interface ClickWindow {
  isDestroyed(): boolean
  isMinimized(): boolean
  restore(): void
  show(): void
  focus(): void
}

/** With the window closed (macOS keeps the app running) a new one opens and takes the chat once its tabs are loaded. */
export function openFromNotification(
  target: ChatTarget,
  d: { win: () => ClickWindow | null; createWindow: () => void; send: (t: ChatTarget) => void; setPending: (t: ChatTarget) => void }
): void {
  const w = d.win()
  if (!w || w.isDestroyed()) {
    d.setPending(target)
    d.createWindow()
    return
  }
  if (w.isMinimized()) w.restore()
  w.show()
  w.focus()
  d.send(target)
}
