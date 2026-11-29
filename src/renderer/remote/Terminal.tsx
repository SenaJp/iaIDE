import { type CSSProperties, type ReactNode, memo, useEffect, useRef, useState } from 'react'
import { type Line, type Span, applyPatch, colorCss } from '@shared/remoteTerm'
import { conn } from './conn'
import { useFollow } from './useFollow'

function spanStyle(s: Span, ansi: string[]): CSSProperties | undefined {
  if (s.fg === undefined && s.bg === undefined && !s.b && !s.i && !s.u && !s.d && !s.inv) return undefined
  let fg = s.fg === undefined ? undefined : colorCss(s.fg, ansi)
  let bg = s.bg === undefined ? undefined : colorCss(s.bg, ansi)
  if (s.inv) [fg, bg] = [bg ?? 'var(--color-term)', fg ?? 'var(--color-ink)']
  return {
    color: fg,
    background: bg,
    fontWeight: s.b ? 600 : undefined,
    fontStyle: s.i ? 'italic' : undefined,
    textDecoration: s.u ? 'underline' : undefined,
    opacity: s.d ? 0.6 : undefined
  }
}

/** Unchanged lines keep their object across patches, so only new or changed lines render again. */
const LineView = memo(function LineView({ line, ansi }: { line: Line; ansi: string[] }): ReactNode {
  return (
    <div className="min-h-[1.35em]">
      {line.map((s, i) => (
        <span key={i} style={spanStyle(s, ansi)}>
          {s.text}
        </span>
      ))}
    </div>
  )
})

/** The Mac's terminal as text, each logical line wrapped at this device's width. */
export function Terminal({ ptyId, ansi }: { ptyId: string; ansi: string[] }): ReactNode {
  const [lines, setLines] = useState<Line[]>([])
  const box = useRef<HTMLDivElement>(null)
  useFollow(box, lines)
  useEffect(() => {
    let cur: Line[] = []
    const off = conn.onMessage((m) => {
      if (m.t === 'term' && m.ptyId === ptyId) setLines((cur = m.lines))
      else if (m.t === 'patch' && m.ptyId === ptyId) setLines((cur = applyPatch(cur, m.patch)))
    })
    conn.watch(ptyId)
    return () => {
      off()
      conn.watch(null)
    }
  }, [ptyId])
  return (
    <div ref={box} className="safe-x wrap h-full overflow-y-auto bg-term py-2 font-mono text-[12px] leading-[1.35]">
      {lines.map((l, i) => (
        <LineView key={i} line={l} ansi={ansi} />
      ))}
    </div>
  )
}
