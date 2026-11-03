import { describe, expect, it } from 'vitest'
import {
  BACKGROUND_PRESETS,
  DEFAULT_BACKGROUND,
  backgroundStyle,
  backgroundUrl,
  clampBackground,
  sanitizeBackground,
  type BackgroundPref
} from '../src/shared/backgrounds'
import { DEFAULT_PREFERENCES, prefsEffects, withDefaults } from '../src/shared/preferences'
import { themeById } from '../src/shared/themes'
import type { Preferences } from '../src/shared/types'

const on = (p: Partial<BackgroundPref>): BackgroundPref => ({ ...DEFAULT_BACKGROUND, ...p })

describe('background model', () => {
  it('catalog has 8 presets with title, Unsplash credit and CDN link', () => {
    expect(BACKGROUND_PRESETS).toHaveLength(8)
    expect(new Set(BACKGROUND_PRESETS.map((p) => p.id)).size).toBe(8)
    for (const p of BACKGROUND_PRESETS) {
      expect(p.title.length).toBeGreaterThan(0)
      expect(p.credit).toBe('Unsplash')
      expect(p.source).toMatch(/^https:\/\/images\.unsplash\.com\/photo-[0-9a-f-]+$/)
    }
  })

  it('preset url and merge keep the chosen preset', () => {
    expect(backgroundUrl(on({ kind: 'preset', preset: 'via-lactea' }))).toBe('iaide-bg://preset/via-lactea.jpg')
    expect(backgroundUrl(on({ kind: 'user', userFile: 'my-photo.png' }))).toBe('iaide-bg://user/my-photo.png')
    expect(backgroundUrl(on({ kind: 'none', preset: 'via-lactea' }))).toBeNull()
    const stored = { background: { kind: 'preset', preset: 'floresta', dim: 50 } } as unknown as Partial<Preferences>
    expect(withDefaults(stored).background).toEqual({ ...DEFAULT_BACKGROUND, kind: 'preset', preset: 'floresta', dim: 50 })
    expect(withDefaults({}).background).toEqual(DEFAULT_BACKGROUND)
    expect(DEFAULT_BACKGROUND).toEqual({ kind: 'none', preset: null, userFile: null, dim: 35, blur: 0, panelOpacity: 80 })
  })

  it('preset url and merge: a background-only change repaints the window', () => {
    const prev = DEFAULT_PREFERENCES
    expect(prefsEffects(prev, { ...prev, background: on({ kind: 'preset', preset: 'ondas' }) })).toEqual({ repaint: true, fontSize: false })
    expect(prefsEffects(prev, { ...prev, theme: 'nord' }).repaint).toBe(true)
    expect(prefsEffects(prev, { ...prev, showInspector: false })).toEqual({ repaint: false, fontSize: false })
    expect(prefsEffects(prev, { ...prev, terminalFontSize: 14 })).toEqual({ repaint: false, fontSize: true })
  })

  it('clamps dim 0–80, blur 0–20, opacity 40–100, rounded', () => {
    expect(clampBackground({ dim: 95, blur: -2, panelOpacity: 12 })).toMatchObject({ dim: 80, blur: 0, panelOpacity: 40 })
    expect(clampBackground({ dim: -1, blur: 33, panelOpacity: 140 })).toMatchObject({ dim: 0, blur: 20, panelOpacity: 100 })
    expect(clampBackground({ dim: 12.6, blur: 4.4, panelOpacity: 66.5 })).toMatchObject({ dim: 13, blur: 4, panelOpacity: 67 })
    expect(clampBackground({ dim: Number.NaN, kind: 'bogus' as never, userFile: '../etc/passwd' })).toMatchObject({ dim: 35, kind: 'none', userFile: null })
  })

  it('sanitize falls back to no background for a missing user file or unknown preset', () => {
    const exists = (n: string): boolean => n === 'here.jpg'
    expect(sanitizeBackground(on({ kind: 'user', userFile: 'gone.jpg' }), exists)).toMatchObject({ kind: 'none', userFile: null })
    expect(sanitizeBackground(on({ kind: 'user', userFile: 'here.jpg' }), exists)).toMatchObject({ kind: 'user', userFile: 'here.jpg' })
    expect(sanitizeBackground(on({ kind: 'preset', preset: 'nope' }), exists)).toMatchObject({ kind: 'none' })
    expect(sanitizeBackground(on({ kind: 'preset', preset: 'ondas', userFile: 'gone.jpg' }), exists)).toMatchObject({ kind: 'preset', preset: 'ondas', userFile: null })
  })
})

describe('background style', () => {
  const theme = themeById('iaide')
  const { ground, panel, term } = theme.ui

  it('translucent tokens use the theme color at panelOpacity for ground, panel and term', () => {
    const st = backgroundStyle(on({ kind: 'preset', preset: 'nebulosa', panelOpacity: 65 }), theme)
    expect(st.image).toBe('iaide-bg://preset/nebulosa.jpg')
    expect(st.tokens).toEqual({
      ground: `color-mix(in srgb, ${ground} 65%, transparent)`,
      panel: `color-mix(in srgb, ${panel} 65%, transparent)`,
      term: `color-mix(in srgb, ${term} 65%, transparent)`
    })
    expect(st.terminalBackground).toBe('#00000000')
  })

  it('dim and blur map to overlay opacity and radius', () => {
    const st = backgroundStyle(on({ kind: 'preset', preset: 'ondas', dim: 80, blur: 20 }), theme)
    expect(st.dim).toBe(0.8)
    expect(st.blur).toBe(20)
    expect(backgroundStyle(on({ kind: 'preset', preset: 'ondas', dim: 0, blur: 0 }), theme)).toMatchObject({ dim: 0, blur: 0 })
  })

  it('no background keeps solid theme colors and an opaque terminal', () => {
    const st = backgroundStyle(on({ kind: 'none', preset: 'ondas', dim: 50, blur: 10, panelOpacity: 40 }), theme)
    expect(st).toEqual({ image: null, dim: 0, blur: 0, tokens: { ground, panel, term }, terminalBackground: term })
  })
})
