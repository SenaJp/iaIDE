import type { Theme } from './themes'

export type BackgroundKind = 'none' | 'preset' | 'user'

export interface BackgroundPref {
  kind: BackgroundKind
  /** Catalog id of the chosen (or last chosen) preset. */
  preset: string | null
  /** File name inside userData/backgrounds of the user's own image (picked file or downloaded link). */
  userFile: string | null
  /** Black overlay over the image, 0–80 %. */
  dim: number
  /** Image blur radius, 0–20 px. */
  blur: number
  /** Opacity of the ground, panel and terminal surfaces over the image, 40–100 %. */
  panelOpacity: number
}

export interface BackgroundPreset {
  id: string
  title: string
  credit: string
  /** The original photo on the Unsplash CDN. */
  source: string
}

const unsplash = (id: string, title: string, photo: string): BackgroundPreset => ({
  id,
  title,
  credit: 'Unsplash',
  source: `https://images.unsplash.com/photo-${photo}`
})

/** Shipped in resources/backgrounds as `<id>.jpg` (2560 px) and `<id>-thumb.jpg` (480×300). */
export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  unsplash('via-lactea', 'Via Láctea', '1519681393784-d120267933ba'),
  unsplash('mar-de-nuvens', 'Mar de nuvens', '1506905925346-21bda4d32df4'),
  unsplash('cordilheira', 'Cordilheira ao entardecer', '1477346611705-65d1883cee1e'),
  unsplash('floresta', 'Floresta', '1441974231531-c6227db76b6e'),
  unsplash('lago', 'Lago entre montanhas', '1493246507139-91e8fad9978e'),
  unsplash('terra-noite', 'Terra à noite', '1451187580459-43490279c0fa'),
  unsplash('nebulosa', 'Nebulosa', '1462331940025-496dfbfc7564'),
  unsplash('ondas', 'Ondas', '1618005182384-a83a8bd57fbe')
]

export const DEFAULT_BACKGROUND: BackgroundPref = { kind: 'none', preset: null, userFile: null, dim: 35, blur: 0, panelOpacity: 80 }

export const BACKGROUND_SCHEME = 'iaide-bg'
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif']
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024

/** A bare file name we are willing to serve: no separators, no `..`, an image extension. */
export function isImageName(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    !name.includes('..') &&
    /^[a-z0-9][a-z0-9._-]*$/i.test(name) &&
    IMAGE_EXTENSIONS.includes(name.split('.').pop()!.toLowerCase())
  )
}

function clampInt(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback
  return Math.min(hi, Math.max(lo, n))
}

/** Fill missing fields and bound dim (0–80), blur (0–20) and panel opacity (40–100). */
export function clampBackground(p: Partial<BackgroundPref> | undefined): BackgroundPref {
  const d = DEFAULT_BACKGROUND
  return {
    kind: p?.kind === 'preset' || p?.kind === 'user' ? p.kind : 'none',
    preset: typeof p?.preset === 'string' ? p.preset : null,
    userFile: isImageName(p?.userFile) ? p.userFile : null,
    dim: clampInt(p?.dim, 0, 80, d.dim),
    blur: clampInt(p?.blur, 0, 20, d.blur),
    panelOpacity: clampInt(p?.panelOpacity, 40, 100, d.panelOpacity)
  }
}

/** Fall back to no background when the chosen preset is unknown or the user's file is gone. */
export function sanitizeBackground(p: BackgroundPref, userFileExists: (name: string) => boolean): BackgroundPref {
  const userOk = p.userFile !== null && userFileExists(p.userFile)
  const next = userOk ? p : { ...p, userFile: null }
  if (p.kind === 'preset' && !BACKGROUND_PRESETS.some((x) => x.id === p.preset)) return { ...next, kind: 'none' }
  if (p.kind === 'user' && !userOk) return { ...next, kind: 'none' }
  return next
}

export function presetUrl(id: string, thumb = false): string {
  return `${BACKGROUND_SCHEME}://preset/${id}${thumb ? '-thumb' : ''}.jpg`
}

export function userImageUrl(file: string): string {
  return `${BACKGROUND_SCHEME}://user/${encodeURIComponent(file)}`
}

/** The image the window should show, or null for none. */
export function backgroundUrl(p: BackgroundPref): string | null {
  if (p.kind === 'preset' && p.preset) return presetUrl(p.preset)
  if (p.kind === 'user' && p.userFile) return userImageUrl(p.userFile)
  return null
}

export interface BackgroundStyle {
  /** Image URL, or null to paint the theme's solid colors. */
  image: string | null
  /** Black overlay opacity, 0–0.8. */
  dim: number
  /** Blur radius in px. */
  blur: number
  /** CSS values for the surfaces that sit over the image. */
  tokens: Record<'ground' | 'panel' | 'term', string>
  /** xterm's own background; transparent over an image so the (translucent) term surface shows through. */
  terminalBackground: string
}

export function backgroundStyle(p: BackgroundPref, theme: Theme): BackgroundStyle {
  const image = backgroundUrl(p)
  const { ground, panel, term } = theme.ui
  if (!image) return { image: null, dim: 0, blur: 0, tokens: { ground, panel, term }, terminalBackground: term }
  const see = (c: string): string => `color-mix(in srgb, ${c} ${p.panelOpacity}%, transparent)`
  return {
    image,
    dim: p.dim / 100,
    blur: p.blur,
    tokens: { ground: see(ground), panel: see(panel), term: see(term) },
    terminalBackground: '#00000000'
  }
}
