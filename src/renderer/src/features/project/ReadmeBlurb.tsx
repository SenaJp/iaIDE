import { ChevronDown } from 'lucide-react'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { readmeIntro } from '@shared/readme'
import { ExternalLink } from '../../components/ui'
import { call, useQuery } from '../../lib/api'

/** Height of the collapsed README, about four lines. */
const COLLAPSED_PX = 96

/** The project's README: the start of it, with "Ver mais" to read the rest in place. */
export function ReadmeBlurb({ projectId, name }: { projectId: string; name: string }): ReactNode {
  const q = useQuery(() => call('projects:readme', projectId), [projectId])
  const md = q.data ? readmeIntro(q.data.markdown, name) : null
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [tall, setTall] = useState(false)

  // Only a README taller than the cut gets the fade and the button; re-measured as the window resizes.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = (): void => setTall(el.scrollHeight > COLLAPSED_PX + 4)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [md])

  if (q.loading && !q.data) return <div className="h-5" aria-hidden />
  if (!md) return <p className="text-xs text-ink-faint">Sem README.md na raiz do projeto</p>

  const clipped = tall && !open
  return (
    <div className="max-w-[72ch]">
      <div
        ref={box}
        id={`readme-${projectId}`}
        className="markdown selectable overflow-hidden text-[13px] leading-[1.55] text-ink-muted"
        style={
          clipped
            ? {
                maxHeight: COLLAPSED_PX,
                maskImage: 'linear-gradient(to bottom, #000 45%, transparent)',
                WebkitMaskImage: 'linear-gradient(to bottom, #000 45%, transparent)'
              }
            : undefined
        }
      >
        <Markdown
          components={{
            a: ({ href, children, node: _node }) =>
              href && /^https?:\/\//.test(href) ? <ExternalLink href={href}>{children}</ExternalLink> : <span>{children}</span>,
            img: ({ alt }) => <span>{alt}</span>
          }}
        >
          {md}
        </Markdown>
      </div>
      {tall && (
        <button
          className="mt-1 inline-flex items-center gap-1 rounded-[4px] text-xs font-medium text-ink-muted hover:text-ink"
          aria-expanded={open}
          aria-controls={`readme-${projectId}`}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Ver menos' : 'Ver mais'}
          <ChevronDown size={13} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </button>
      )}
    </div>
  )
}
