import { describe, expect, it } from 'vitest'
import { PROJECT_COLORS } from '../src/shared/menus'
import { EMOJI_GRID, contrast, luminance, normalizeEmoji, plateColors } from '../src/shared/projectBadge'
import { THEMES, themeById } from '../src/shared/themes'

const dark = themeById('iaide')
const light = themeById('gruvbox-light')
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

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
      }
    }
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
