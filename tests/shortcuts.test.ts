import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, withDefaults, withSidebarToggled } from '../src/shared/preferences'
import { type KeyLike, isFindKey, isToggleSidebarKey, sidebarLayout } from '../src/shared/shortcuts'
import type { Preferences } from '../src/shared/types'

const key = (k: Partial<KeyLike> = {}): KeyLike => ({ key: 'b', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...k })

describe('isToggleSidebarKey', () => {
  it('cmd b toggles the sidebar', () => {
    expect(isToggleSidebarKey(key({ metaKey: true }), 'darwin')).toBe(true)
    expect(isToggleSidebarKey(key({ metaKey: true, key: 'B' }), 'darwin')).toBe(true)
    expect(isToggleSidebarKey(key({ ctrlKey: true }), 'linux')).toBe(true)
    expect(isToggleSidebarKey(key({ ctrlKey: true }), 'win32')).toBe(true)
  })

  it('other combinations do not toggle', () => {
    expect(isToggleSidebarKey(key({ metaKey: true, shiftKey: true }), 'darwin')).toBe(false)
    expect(isToggleSidebarKey(key({ metaKey: true, altKey: true }), 'darwin')).toBe(false)
    expect(isToggleSidebarKey(key({ metaKey: true, key: 'n' }), 'darwin')).toBe(false)
    expect(isToggleSidebarKey(key(), 'darwin')).toBe(false)
    // Ctrl+B on macOS is the terminal's "back one char"; ⌘B elsewhere is not the shortcut.
    expect(isToggleSidebarKey(key({ ctrlKey: true }), 'darwin')).toBe(false)
    expect(isToggleSidebarKey(key({ metaKey: true }), 'linux')).toBe(false)
    expect(isToggleSidebarKey(key({ metaKey: true, ctrlKey: true }), 'darwin')).toBe(false)
    // Holding ⌘B toggles once, not on every auto-repeat.
    expect(isToggleSidebarKey(key({ metaKey: true, repeat: true }), 'darwin')).toBe(false)
  })
})

describe('showSidebar preference', () => {
  it('sidebar visible by default and saved state kept', () => {
    expect(DEFAULT_PREFERENCES.showSidebar).toBe(true)
    const { showSidebar: _, ...older } = DEFAULT_PREFERENCES
    expect(withDefaults(older as Partial<Preferences>).showSidebar).toBe(true)
    expect(withDefaults({ ...DEFAULT_PREFERENCES, showSidebar: false }).showSidebar).toBe(false)
  })
})

describe('sidebar toggle and layout', () => {
  it('toggle flips the sidebar both ways and keeps the rest', () => {
    const hidden = withSidebarToggled(DEFAULT_PREFERENCES)
    expect(hidden.showSidebar).toBe(false)
    expect(withSidebarToggled(hidden).showSidebar).toBe(true)
    expect({ ...hidden, showSidebar: true }).toEqual(DEFAULT_PREFERENCES)
  })

  it('hidden layout shows the button and insets headers', () => {
    expect(sidebarLayout(false)).toEqual({ sidebar: false, showButton: true, dataSidebar: 'hidden' })
    expect(sidebarLayout(true)).toEqual({ sidebar: true, showButton: false, dataSidebar: 'shown' })
  })
})

describe('isFindKey', () => {
  it('find key', () => {
    expect(isFindKey(key({ key: 'f', metaKey: true }), 'darwin')).toBe(true)
    expect(isFindKey(key({ key: 'F', metaKey: true }), 'darwin')).toBe(true)
    expect(isFindKey(key({ key: 'f', ctrlKey: true }), 'linux')).toBe(true)
    expect(isFindKey(key({ key: 'f', ctrlKey: true }), 'win32')).toBe(true)
    // Ctrl+F on macOS is the terminal's "forward one char"; ⌘F elsewhere is not the shortcut.
    expect(isFindKey(key({ key: 'f', ctrlKey: true }), 'darwin')).toBe(false)
    expect(isFindKey(key({ key: 'f', metaKey: true }), 'linux')).toBe(false)
    expect(isFindKey(key({ key: 'f', metaKey: true, shiftKey: true }), 'darwin')).toBe(false)
    expect(isFindKey(key({ key: 'f', metaKey: true, altKey: true }), 'darwin')).toBe(false)
    expect(isFindKey(key({ key: 'g', metaKey: true }), 'darwin')).toBe(false)
    expect(isFindKey(key({ key: 'f' }), 'darwin')).toBe(false)
  })
})
