/** Keys the renderer listens for itself (no application menu yet). */
export interface KeyLike {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** ⌘B on macOS, Ctrl+B elsewhere; Shift or Option/Alt held means another shortcut. */
export function isToggleSidebarKey(e: KeyLike, platform: string): boolean {
  const mod = platform === 'darwin' ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  return mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b'
}
