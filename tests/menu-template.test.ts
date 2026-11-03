import { describe, expect, it } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import { popupMenu, toMenuTemplate } from '../src/main/services/menu'

describe('menu template', () => {
  it('maps separators, enabled, checked and submenus', () => {
    const t = toMenuTemplate(
      [
        { id: 'a', label: 'A' },
        { separator: true },
        { id: 'b', label: 'B', enabled: false },
        { id: 'sub', label: 'Sub', submenu: [{ id: 'c', label: 'C', checked: true }, { id: 'd', label: 'D', checked: false }] }
      ],
      () => {}
    )
    expect(t[0]).toMatchObject({ label: 'A', enabled: true })
    expect(t[0].type).toBeUndefined()
    expect(t[1]).toEqual({ type: 'separator' })
    expect(t[2]).toMatchObject({ label: 'B', enabled: false })
    const sub = t[3].submenu as MenuItemConstructorOptions[]
    expect(t[3]).toMatchObject({ label: 'Sub', enabled: true })
    expect(sub[0]).toMatchObject({ label: 'C', type: 'checkbox', checked: true })
    expect(sub[1]).toMatchObject({ label: 'D', type: 'checkbox', checked: false })
  })

  it('click resolves the item id', async () => {
    const p = popupMenu([{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], (t, onClose) => {
      ;(t[1].click as () => void)()
      onClose()
    })
    expect(await p).toBe('b')
  })

  it('submenu click resolves its id', async () => {
    const p = popupMenu([{ id: 'open', label: 'Abrir em', submenu: [{ id: 'open:vscode', label: 'VS Code' }] }], (t, onClose) => {
      onClose()
      ;((t[0].submenu as MenuItemConstructorOptions[])[0].click as () => void)()
    })
    expect(await p).toBe('open:vscode')
  })

  it('dismiss resolves null', async () => {
    expect(await popupMenu([{ id: 'a', label: 'A' }], (_t, onClose) => onClose())).toBeNull()
  })
})
