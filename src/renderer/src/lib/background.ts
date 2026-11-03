import { type BackgroundPref, backgroundStyle, clampBackground } from '@shared/backgrounds'
import { themeById } from '@shared/themes'

const STORAGE_KEY = 'iaide-background'

/**
 * Show the background image behind the window and turn the ground/panel/term tokens translucent.
 * Call after applyTheme, which resets those tokens to the theme's solid colors.
 */
export function applyBackground(pref: BackgroundPref, themeId: string): void {
  const st = backgroundStyle(pref, themeById(themeId))
  const root = document.documentElement
  root.style.setProperty('--color-ground', st.tokens.ground)
  root.style.setProperty('--color-panel', st.tokens.panel)
  root.style.setProperty('--color-term', st.tokens.term)
  if (st.image) {
    root.dataset.bg = 'on'
    root.style.setProperty('--bg-image', `url("${st.image}")`)
    root.style.setProperty('--bg-dim', String(st.dim))
    root.style.setProperty('--bg-blur', `${st.blur}px`)
  } else {
    delete root.dataset.bg
    for (const v of ['--bg-image', '--bg-dim', '--bg-blur']) root.style.removeProperty(v)
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pref))
  } catch {
    // storage unavailable; the background still arrives with the preferences a moment later
  }
}

/** Boot-time counterpart of applyStoredTheme: paint the last background before preferences load. */
export function applyStoredBackground(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) applyBackground(clampBackground(JSON.parse(raw) as Partial<BackgroundPref>), document.documentElement.dataset.theme ?? '')
  } catch {
    // no storage or a broken entry: stay on the solid theme
  }
}
