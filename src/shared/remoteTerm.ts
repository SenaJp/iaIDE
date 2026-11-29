// Terminal lines sent to the phone: styled spans, and patches so each update carries only what changed.

/** 0-255 = xterm palette index; string = true color `#rrggbb`. */
export type Color = number | string

export interface Span {
  text: string
  fg?: Color
  bg?: Color
  b?: 1
  i?: 1
  u?: 1
  d?: 1
  inv?: 1
}

export type Line = Span[]

export interface Patch {
  /** Lines removed from the top (scrollback trimmed). */
  drop: number
  /** First line, after the drop, that changed; `lines` replace everything from here. */
  from: number
  lines: Line[]
  total: number
}

const key = (l: Line | undefined): string => (l ? JSON.stringify(l) : '')

/** Tops tried as the new first line; the screen only ever scrolls by what one update printed. */
const DROP_SEARCH = 500

export function diffLines(prev: Line[], next: Line[]): Patch {
  const pk = prev.map(key)
  const nk = next.map(key)
  const firstChange = (drop: number): number => {
    let i = 0
    while (i < nk.length && drop + i < pk.length && pk[drop + i] === nk[i]) i++
    return i
  }
  let best = { drop: 0, from: firstChange(0) }
  for (let d = 1; d <= Math.min(DROP_SEARCH, pk.length) && best.from < nk.length; d++) {
    if (pk[d] !== nk[0]) continue
    const from = firstChange(d)
    if (from > best.from) best = { drop: d, from }
  }
  return { drop: best.drop, from: best.from, lines: next.slice(best.from), total: next.length }
}

export function applyPatch(prev: Line[], p: Patch): Line[] {
  return [...prev.slice(p.drop, p.drop + p.from), ...p.lines]
}

const hex = (n: number): string => n.toString(16).padStart(2, '0')
const CUBE = [0, 95, 135, 175, 215, 255]

/** CSS color of a span color; 0-15 come from the Mac's theme so the phone reads like its terminal. */
export function colorCss(c: Color, ansi: string[]): string {
  if (typeof c === 'string') return c
  if (c < 16) return ansi[c]
  if (c < 232) {
    const n = c - 16
    return '#' + [Math.floor(n / 36), Math.floor(n / 6) % 6, n % 6].map((v) => hex(CUBE[v])).join('')
  }
  return '#' + hex(8 + 10 * (c - 232)).repeat(3)
}
