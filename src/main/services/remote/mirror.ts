import { type IBuffer, type IBufferCell, Terminal } from '@xterm/headless'
import { type Line, type Patch, type Span, diffLines } from '@shared/remoteTerm'

export const MIRROR_LINES = 5000

type Style = Omit<Span, 'text'>

function styleOf(c: IBufferCell): Style {
  const s: Style = {}
  if (!c.isFgDefault()) s.fg = c.isFgRGB() ? '#' + c.getFgColor().toString(16).padStart(6, '0') : c.getFgColor()
  if (!c.isBgDefault()) s.bg = c.isBgRGB() ? '#' + c.getBgColor().toString(16).padStart(6, '0') : c.getBgColor()
  if (c.isBold()) s.b = 1
  if (c.isItalic()) s.i = 1
  if (c.isUnderline()) s.u = 1
  if (c.isDim()) s.d = 1
  if (c.isInverse()) s.inv = 1
  return s
}

const sameStyle = (a: Style, b: Style): boolean => a.fg === b.fg && a.bg === b.bg && a.b === b.b && a.i === b.i && a.u === b.u && a.d === b.d && a.inv === b.inv

/** Trailing spaces with nothing painted are layout, not content: the phone wraps at its own width. */
function trimEnd(line: Line): Line {
  const out = [...line]
  while (out.length) {
    const last = out[out.length - 1]
    if (last.bg !== undefined || last.inv) break
    const text = last.text.replace(/ +$/, '')
    if (text) {
      out[out.length - 1] = { ...last, text }
      break
    }
    out.pop()
  }
  return out
}

/** Logical lines of a buffer: rows the terminal wrapped are joined, cells grouped into styled spans. */
export function reflow(buffer: IBuffer): Line[] {
  const lines: Line[] = []
  const cell = buffer.getNullCell()
  for (let y = 0; y < buffer.length; y++) {
    const row = buffer.getLine(y)
    if (!row) continue
    const spans: Span[] = row.isWrapped && lines.length ? lines.pop()! : []
    // Cells never written (no char, no background) past the content are padding: a terminal widened
    // without reflow leaves them between a row and its wrapped continuation.
    let end = row.length
    while (end > 0 && !row.getCell(end - 1, cell)!.getChars() && cell.isBgDefault()) end--
    for (let x = 0; x < end; x++) {
      row.getCell(x, cell)
      if (cell.getWidth() === 0) continue
      const style = styleOf(cell)
      const ch = cell.getChars() || ' '
      const last = spans[spans.length - 1]
      if (last && sameStyle(last, style)) last.text += ch
      else spans.push({ text: ch, ...style })
    }
    lines.push(spans)
  }
  const out = lines.map(trimEnd)
  while (out.length && !out[out.length - 1].length) out.pop()
  return out.slice(-MIRROR_LINES)
}

interface Entry {
  term: Terminal
  last: Line[] | null
  subs: Set<(p: Patch) => void>
  timer: ReturnType<typeof setTimeout> | null
}

/**
 * A headless copy of every PTY at the Mac's size, so a phone opening a chat sees its history and then
 * gets throttled patches. It never sets the PTY's size: only `resize` from the Mac's terminal does.
 */
export class TermMirror {
  private entries = new Map<string, Entry>()

  constructor(private o: { throttleMs?: number } = {}) {}

  write(ptyId: string, data: string): void {
    const e = this.entry(ptyId)
    e.term.write(data, () => this.changed(e))
  }

  resize(ptyId: string, cols: number, rows: number): void {
    const e = this.entry(ptyId)
    if (e.term.cols === cols && e.term.rows === rows) return
    e.term.resize(cols, rows)
    this.changed(e)
  }

  /** Resolves once every write so far is parsed. */
  flush(ptyId: string): Promise<void> {
    return new Promise((r) => this.entry(ptyId).term.write('', r))
  }

  drop(ptyId: string): void {
    const e = this.entries.get(ptyId)
    if (!e) return
    if (e.timer) clearTimeout(e.timer)
    e.term.dispose()
    this.entries.delete(ptyId)
  }

  snapshot(ptyId: string): Line[] {
    const e = this.entries.get(ptyId)
    return e ? reflow(e.term.buffer.active) : []
  }

  /** Lines the watcher starts from, and patches from there on. */
  subscribe(ptyId: string, cb: (p: Patch) => void): { lines: Line[]; off: () => void } {
    const e = this.entry(ptyId)
    e.last ??= reflow(e.term.buffer.active)
    e.subs.add(cb)
    return {
      lines: e.last,
      off: () => {
        e.subs.delete(cb)
        // A watcher that comes back later reflows from the buffer, not from a copy that stopped updating.
        if (!e.subs.size) e.last = null
      }
    }
  }

  private entry(ptyId: string): Entry {
    let e = this.entries.get(ptyId)
    if (!e) {
      e = { term: new Terminal({ cols: 120, rows: 32, scrollback: MIRROR_LINES, allowProposedApi: true }), last: null, subs: new Set(), timer: null }
      this.entries.set(ptyId, e)
    }
    return e
  }

  private changed(e: Entry): void {
    if (!e.subs.size || e.timer) {
      // Nobody watching: the next subscriber reflows from the buffer itself.
      if (!e.subs.size) e.last = null
      return
    }
    e.timer = setTimeout(() => {
      e.timer = null
      if (!e.subs.size) return void (e.last = null)
      const next = reflow(e.term.buffer.active)
      const patch = diffLines(e.last ?? [], next)
      e.last = next
      if (!patch.drop && !patch.lines.length && patch.from === patch.total) return
      for (const cb of e.subs) cb(patch)
    }, this.o.throttleMs ?? 100)
  }
}
