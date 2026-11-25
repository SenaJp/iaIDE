// Look of a project row: a raised plate in the project's color, and an optional emoji. Pure, so contrast is tested.
import type { Theme } from './themes'

export interface PlateColors {
  /** Gradient stops, lighter on top. */
  top: string
  bottom: string
  /** Middle of the gradient: what text contrast is measured against. */
  mid: string
  edge: string
  /** Thin inner line along the top edge. */
  highlight: string
  /** Short drop shadow under the plate. */
  shadow: string
  /** Project name; a shade of the plate's own color, never a plain grey. */
  text: string
  /** Chevron and worktree count. */
  textMuted: string
  /** Pending counter chip, in the waiting or the new-reply state color. */
  pendingWait: Chip
  pendingRun: Chip
}

/** An opaque chip on the plate and its ink. */
export interface Chip {
  fg: string
  bg: string
}

const MIN_CONTRAST = 4.5
/** Least contrast between the gradient's stops, and between the edge and the plate, so a plate always shows. */
const MIN_STEP = 1.06
/** Least contrast between a counter chip and the plate under it. */
const MIN_CHIP = 1.3

type Rgb = [number, number, number]

const parse = (hex: string): Rgb => {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6)
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0) as Rgb
}
const toHex = (c: Rgb): string => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')

/** `t` of `a` and `1 - t` of `b`, in sRGB. */
export function mix(a: string, b: string, t: number): string {
  const x = parse(a)
  const y = parse(b)
  return toHex([0, 1, 2].map((i) => x[i] * t + y[i] * (1 - t)) as Rgb)
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, 1–21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const rgba = (hex: string, alpha: number): string => `rgba(${parse(hex).join(', ')}, ${alpha})`

/**
 * Walk `start` toward the theme's extreme (white on dark, black on light) until it reads on `bg`; a custom color can
 * make the plate light on a dark theme, so then toward the opposite extreme. Mixing with white or black keeps the hue.
 */
function readable(start: string, bg: string, kind: Theme['kind']): string {
  const [near, far] = kind === 'dark' ? ['#ffffff', '#000000'] : ['#000000', '#ffffff']
  for (const to of [near, far]) {
    for (let t = 1; t >= -0.001; t -= 0.05) {
      const c = mix(start, to, t)
      if (contrast(c, bg) >= MIN_CONTRAST) return c
    }
  }
  return contrast(near, bg) > contrast(far, bg) ? near : far
}

/** `c` walked toward `lean` (then the opposite extreme) until it sits `MIN_STEP` apart from `from`. */
function apart(c: string, from: string, lean: string): string {
  if (contrast(c, from) >= MIN_STEP) return c
  for (const to of [lean, lean === '#000000' ? '#ffffff' : '#000000']) {
    for (let t = 1; t >= -0.001; t -= 0.02) {
      const x = mix(c, to, t)
      if (contrast(x, from) >= MIN_STEP) return x
    }
  }
  return c
}

/** A wash of the state color over the plate, strengthened until it shows; its ink is that color made readable. */
function chip(state: string, mid: string, kind: Theme['kind']): Chip {
  let bg = mix(state, mid, 0.25)
  for (let t = 0.25; t <= 1.001 && contrast(bg, mid) < MIN_CHIP; t += 0.05) bg = mix(state, mid, t)
  return { bg, fg: readable(state, bg, kind) }
}

const byLight = (a: string, b: string): number => luminance(b) - luminance(a)

/**
 * Plate for a project color (or the theme's neutral surface when `color` is null). Dark themes keep the plate deep
 * (about a third of the color over the panel); light ones keep it pale, so the name stays the loudest thing on it.
 */
export function plateColors(color: string | null, ui: Theme['ui'], kind: Theme['kind']): PlateColors {
  const dark = kind === 'dark'
  const base = color ?? ui.inkMuted
  const amount = color ? (dark ? 0.34 : 0.22) : dark ? 0.1 : 0.08
  const ground = color ? ui.panel : ui.raised
  // More color darkens a light theme's plate and lightens a dark one's: the lighter stop goes on top either way.
  const [lighter, darker] = [mix(base, ground, amount * 1.25), mix(base, ground, amount * 0.75)].sort(byLight)
  // A color at the ground's own tone (e.g. the panel) would give a flat plate: keep the stops a step apart.
  const [top, bottom] = [lighter, apart(darker, lighter, '#000000')].sort(byLight)
  const mid = mix(top, bottom, 0.5)
  const rim = mix(base, ground, Math.min(1, amount * 1.9))
  const edge = apart(rim, mid, luminance(rim) >= luminance(mid) ? '#ffffff' : '#000000')
  const lift = '#ffffff'
  const tint = color ?? ui.ink
  // On a colored plate both start from the color and only walk toward white or black, so they keep its hue.
  const text = readable(color ? mix(tint, dark ? '#ffffff' : '#000000', 0.4) : tint, mid, kind)
  const textMuted = readable(color ? tint : mix(tint, ui.inkMuted, 0.35), mid, kind)
  return {
    top,
    bottom,
    mid,
    edge,
    highlight: rgba(mix(base, lift, 0.35), dark ? 0.22 : 0.7),
    shadow: rgba('#000000', dark ? 0.45 : 0.14),
    text,
    textMuted,
    pendingWait: chip(ui.wait, mid, kind),
    pendingRun: chip(ui.run, mid, kind)
  }
}

/** Common picks for a project; anything else goes through the free field. */
export const EMOJI_GRID = [
  '🚀', '💼', '🛠️', '🎨', '📦', '🧪', '📱', '🌐',
  '🛒', '💳', '📊', '🤖', '🧠', '🔒', '⚡', '🔥',
  '🐛', '📝', '📚', '🎮', '🎵', '🏠', '🚚', '💰',
  '🧩', '🌱', '☕', '🍕', '⭐', '❤️', '🇧🇷', '🦄'
]

// A pictograph counts when it draws as emoji by default, or is asked to by U+FE0F, a skin tone or a ZWJ sequence;
// symbols such as ©, ™ or a bare ❤ draw as text. Then flags (regional pairs) and keycaps.
const EMOJI = /^((?=\p{Extended_Pictographic})\p{Emoji_Presentation}|\p{Extended_Pictographic}[\u{FE0F}\u{200D}\p{Emoji_Modifier}]|\p{Regional_Indicator}{2}|[0-9#*]\u{FE0F}?\u{20E3})/u

/** First grapheme of the text when it is an emoji (pictograph in emoji form, flag or keycap); null otherwise. */
export function normalizeEmoji(text: string): string | null {
  const first = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text.trim())[Symbol.iterator]().next().value?.segment
  return first && EMOJI.test(first) ? first : null
}
