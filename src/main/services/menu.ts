import type { MenuItemConstructorOptions } from 'electron'
import type { MenuItem } from '@shared/types'

/** Electron menu template for our serializable items; `pick` receives the clicked item's id. */
export function toMenuTemplate(items: MenuItem[], pick: (id: string) => void): MenuItemConstructorOptions[] {
  return items.map((it): MenuItemConstructorOptions => {
    if ('separator' in it) return { type: 'separator' }
    if (it.submenu) return { label: it.label, enabled: it.enabled ?? true, submenu: toMenuTemplate(it.submenu, pick) }
    const base = { label: it.label, enabled: it.enabled ?? true, click: () => pick(it.id) }
    return it.checked === undefined ? base : { ...base, type: 'checkbox', checked: it.checked }
  })
}

/**
 * Show a menu and resolve with the chosen id, or null when dismissed.
 * `popup` builds and shows the native menu and calls `onClose` when it closes.
 */
export function popupMenu(
  items: MenuItem[],
  popup: (template: MenuItemConstructorOptions[], onClose: () => void) => void
): Promise<string | null> {
  return new Promise((resolve) => {
    // The close callback can fire before the item's click; defer so a click always wins.
    popup(toMenuTemplate(items, resolve), () => setTimeout(() => resolve(null), 0))
  })
}
