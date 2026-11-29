import { type ReactNode, useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { type ConvItem, conversationItems } from '@shared/remote'
import type { TimelineItem } from '@shared/types'
import { api, conn } from './conn'
import { useFollow } from './useFollow'

/** User messages, answers in markdown and one line per tool; refreshed when the transcript changes. */
export function Conversation({ sessionId, reloadKey }: { sessionId: string | null; reloadKey: number }): ReactNode {
  const [items, setItems] = useState<ConvItem[] | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFollow(box, items)
  useEffect(() => {
    if (!sessionId) return
    const load = (): void => void api<TimelineItem[]>(`/api/timeline/${encodeURIComponent(sessionId)}`).then((t) => setItems(conversationItems(t)), () => undefined)
    load()
    return conn.onMessage((m) => {
      if (m.t === 'index' && (m.sessionIds.length === 0 || m.sessionIds.includes(sessionId))) load()
    })
  }, [sessionId, reloadKey])
  return (
    <div ref={box} className="safe-x h-full overflow-y-auto py-3">
      {!sessionId && <p className="mt-6 text-center text-ink-muted">Aguardando a primeira mensagem…</p>}
      {sessionId && items?.length === 0 && <p className="mt-6 text-center text-ink-muted">Nenhuma mensagem ainda.</p>}
      {items?.map((it) =>
        it.kind === 'user' ? (
          <div key={it.uuid} className="my-2 ml-8 rounded-[12px] bg-raised px-3 py-2 wrap">
            {it.text}
          </div>
        ) : it.kind === 'tool' ? (
          <div key={it.uuid} className="my-1 truncate font-mono text-[12px] text-ink-faint">
            {it.text}
          </div>
        ) : (
          <div key={it.uuid} className="md my-2 text-[15px] [overflow-wrap:anywhere]">
            <Markdown>{it.text}</Markdown>
          </div>
        )
      )}
    </div>
  )
}
