import { type Theme, type UiToken, themeById } from '@shared/themes'

const STORAGE_KEY = 'iaide-theme'

/** Override the styles.css design tokens on <html>; every Tailwind color utility follows. */
export function applyTheme(t: Theme): void {
  const root = document.documentElement
  for (const [token, value] of Object.entries(t.ui) as [UiToken, string][]) {
    root.style.setProperty(`--color-${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value)
  }
  root.style.setProperty('--color-popover', t.ui.panel)
  root.style.colorScheme = t.kind
  root.dataset.theme = t.id
  try {
    localStorage.setItem(STORAGE_KEY, t.id)
  } catch {
    // storage unavailable; the theme still arrives with the preferences a moment later
  }
}

/** Apply the last used theme synchronously at boot, before preferences load, so a light theme never flashes dark. */
export function applyStoredTheme(): void {
  try {
    applyTheme(themeById(localStorage.getItem(STORAGE_KEY) ?? undefined))
  } catch {
    // no storage: keep the stylesheet defaults
  }
}
