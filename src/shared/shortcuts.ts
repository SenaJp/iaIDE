/** Keys the renderer listens for itself (no application menu yet). */
export interface KeyLike {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  /** Held key auto-repeat. */
  repeat?: boolean
}

/** ⌘B on macOS, Ctrl+B elsewhere; Shift or Option/Alt held means another shortcut; a held key toggles once. */
export function isToggleSidebarKey(e: KeyLike, platform: string): boolean {
  const mod = platform === 'darwin' ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  return mod && !e.shiftKey && !e.altKey && !e.repeat && e.key.toLowerCase() === 'b'
}

/** ⌘⇧E on macOS, Ctrl+Shift+E elsewhere: collapse or expand every sidebar project and chat list; a held key toggles once. */
export function isCollapseAllKey(e: KeyLike, platform: string): boolean {
  const mod = platform === 'darwin' ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  return mod && e.shiftKey && !e.altKey && !e.repeat && e.key.toLowerCase() === 'e'
}

/** ⌘F on macOS, Ctrl+F elsewhere, no other modifier: focus the project view's chat search. */
export function isFindKey(e: KeyLike, platform: string): boolean {
  const mod = platform === 'darwin' ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  return mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f'
}

/** How the collapse-all shortcut is written on this platform. */
export function collapseAllShortcut(platform: string): string {
  return platform === 'darwin' ? '⌘⇧E' : 'Ctrl+Shift+E'
}

/** What the window shows for `showSidebar`: the sidebar panel, or the "Mostrar barra lateral" button with headers inset past it. */
export function sidebarLayout(showSidebar: boolean): { sidebar: boolean; showButton: boolean; dataSidebar: 'shown' | 'hidden' } {
  return showSidebar ? { sidebar: true, showButton: false, dataSidebar: 'shown' } : { sidebar: false, showButton: true, dataSidebar: 'hidden' }
}
