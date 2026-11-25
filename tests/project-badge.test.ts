import { describe, expect, it } from 'vitest'
import { PROJECT_COLORS } from '../src/shared/menus'
import { EMOJI_GRID, contrast, luminance, normalizeEmoji, plateColors } from '../src/shared/projectBadge'
import { THEMES, themeById } from '../src/shared/themes'

const dark = themeById('iaide')
const light = themeById('gruvbox-light')
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** HSV hue in degrees (NaN for a grey). */
function hue(hex: string): number {
  const [r, g, b] = rgb(hex)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (!d) return NaN
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}
/** Angle between the hues of two colors; 180 when either is a grey. */
function hueGap(a: string, b: string): number {
  const d = Math.abs(hue(a) - hue(b)) % 360
  return Number.isNaN(d) ? 180 : Math.min(d, 360 - d)
}
/** PB-04 AC 2: the pending counter's ink reads on its chip, and the chip shows on the plate. */
function expectPendingChips(c: string | null, t: (typeof THEMES)[number]): void {
  const p = plateColors(c, t.ui, t.kind)
  for (const k of ['pendingWait', 'pendingRun'] as const) {
    expect(contrast(p[k].fg, p[k].bg), `${t.id} ${c} ${k} ink`).toBeGreaterThanOrEqual(4.5)
    expect(contrast(p[k].bg, p.mid), `${t.id} ${c} ${k} chip`).toBeGreaterThanOrEqual(1.3)
  }
}
/** PB-04 AC 4: the plate's name and muted text carry the project's hue. */
function expectProjectHue(c: string, t: (typeof THEMES)[number]): void {
  const p = plateColors(c, t.ui, t.kind)
  expect(hueGap(p.text, c), `${t.id} ${c} text ${p.text}`).toBeLessThanOrEqual(15)
  expect(hueGap(p.textMuted, c), `${t.id} ${c} muted ${p.textMuted}`).toBeLessThanOrEqual(15)
}

describe('plateColors', () => {
  it('colored plate is a lighter-on-top gradient of the color', () => {
    for (const t of [dark, light]) {
      const p = plateColors('#e5484d', t.ui, t.kind)
      expect(luminance(p.top)).toBeGreaterThan(luminance(p.bottom))
      // The plate carries the project's hue: red dominates the middle of a red plate.
      const [r, g, b] = rgb(p.mid)
      expect(r).toBeGreaterThan(g + 20)
      expect(r).toBeGreaterThan(b + 20)
      for (const k of ['edge', 'highlight', 'shadow'] as const) expect(p[k]).toMatch(/^(#[0-9a-f]{6}|rgba\([\d., ]+\))$/)
      expect(p.edge).not.toBe(p.mid)
    }
    // A custom color equal to the theme's panel still draws a gradient with an edge.
    for (const t of THEMES) {
      const p = plateColors(t.ui.panel, t.ui, t.kind)
      expect(luminance(p.top), `${t.id} panel`).toBeGreaterThan(luminance(p.bottom))
      expect(p.edge, `${t.id} panel`).not.toBe(p.mid)
    }
  })

  it('plate keeps a visible step on every color, including the theme panel', () => {
    for (const t of THEMES) {
      for (const c of [...PROJECT_COLORS.map((x) => x.hex), null, t.ui.panel, t.ui.raised, t.ui.ground, '#ffffff', '#000000', '#808080']) {
        const p = plateColors(c, t.ui, t.kind)
        expect(luminance(p.top), `${t.id} ${c} lighter on top`).toBeGreaterThan(luminance(p.bottom))
        expect(contrast(p.top, p.bottom), `${t.id} ${c} top/bottom`).toBeGreaterThanOrEqual(1.06)
        expect(contrast(p.edge, p.mid), `${t.id} ${c} edge/mid`).toBeGreaterThanOrEqual(1.06)
      }
    }
  })

  it('neutral plate without color', () => {
    for (const t of [dark, light]) {
      const p = plateColors(null, t.ui, t.kind)
      expect(luminance(p.top)).toBeGreaterThan(luminance(p.bottom))
      // The theme's own surface tone, near its raised surface: no hue added on top of it.
      const chroma = (hex: string): number => Math.max(...rgb(hex)) - Math.min(...rgb(hex))
      expect(chroma(p.mid)).toBeLessThanOrEqual(chroma(t.ui.raised) + 8)
      expect(contrast(p.mid, t.ui.raised)).toBeLessThan(1.35)
    }
  })

  it('text contrast on every preset and theme', () => {
    for (const t of THEMES) {
      for (const c of [...PROJECT_COLORS.map((x) => x.hex), null, '#ffffff', '#000000', '#808080']) {
        const p = plateColors(c, t.ui, t.kind)
        expect(contrast(p.text, p.mid), `${t.id} ${c} text`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.textMuted, p.mid), `${t.id} ${c} muted`).toBeGreaterThanOrEqual(4.5)
        expectPendingChips(c, t)
      }
      // A shade of the project's color, not the theme's grey ink.
      for (const { hex } of PROJECT_COLORS) expectProjectHue(hex, t)
    }
  })

  it('pending counter contrast on every preset and theme', () => {
    for (const t of THEMES) {
      for (const c of [...PROJECT_COLORS.map((x) => x.hex), null, t.ui.panel, t.ui.wait, t.ui.run, '#ffffff', '#000000', '#808080']) expectPendingChips(c, t)
    }
  })

  it('plate text keeps the project hue', () => {
    for (const t of THEMES) for (const { hex } of PROJECT_COLORS) expectProjectHue(hex, t)
  })
})

describe('emoji', () => {
  it('emoji grid has 32 distinct emojis', () => {
    expect(EMOJI_GRID).toHaveLength(32)
    expect(new Set(EMOJI_GRID).size).toBe(32)
    for (const e of EMOJI_GRID) expect(normalizeEmoji(e)).toBe(e)
  })

  it('normalizeEmoji keeps the first emoji grapheme', () => {
    expect(normalizeEmoji('🚀')).toBe('🚀')
    expect(normalizeEmoji('🇧🇷abc')).toBe('🇧🇷')
    expect(normalizeEmoji('  🛠️ ferramentas')).toBe('🛠️')
    expect(normalizeEmoji('👩‍💻👩‍💻')).toBe('👩‍💻')
    expect(normalizeEmoji('1️⃣')).toBe('1️⃣')
    expect(normalizeEmoji('❤️')).toBe('❤️')
  })

  it('normalizeEmoji refuses text', () => {
    for (const t of ['abc', '', '   ', '1', 'a🚀', '#', '©', '™', '↔']) expect(normalizeEmoji(t)).toBeNull()
  })

  it('normalizeEmoji refuses text-presentation symbols without FE0F', () => {
    // Symbols that render as text unless U+FE0F asks for the emoji form (©, ™ are ⌥G and ⌥2 on macOS).
    for (const t of ['©', '®', '™', '↔', '‼', '▶', '⬆', '〰', '☺', '❤', '©abc', '™ marca']) expect(normalizeEmoji(t), t).toBeNull()
    // The same symbols with U+FE0F are emoji.
    for (const t of ['❤️', '©️', '▶️', '☺️', '⬆️']) expect(normalizeEmoji(t), t).toBe(t)
    expect(normalizeEmoji('❤️abc')).toBe('❤️')
    // Emoji-presentation characters, ZWJ sequences, skin tones, flags (tag flags too) and keycaps stay accepted.
    for (const t of ['⭐', '☕', '⚡', '🚀', '👩‍👩‍👧‍👦', '❤️‍🔥', '👍🏽', '☝🏽', '🇧🇷', '🏳️‍🌈', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', '#️⃣', '*️⃣', '1️⃣']) expect(normalizeEmoji(t), t).toBe(t)
  })
})
