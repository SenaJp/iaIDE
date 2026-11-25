import clsx from 'clsx'
import { X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type AttentionItem, chatBadge, toastMs } from '@shared/attention'
import { openTargetOf } from '@shared/cleanup'
import { Button, IconButton } from '../../components/ui'
import { useStore } from '../../store'
import { openAttentionChat } from './useAttention'

/** In-app toasts, bottom right of the main area; the store keeps at most 3. */
export function Toasts(): ReactNode {
  const toasts = useStore((s) => s.toasts)
  return (
    <div role="status" aria-live="polite" className="pointer-events-none absolute right-4 bottom-4 z-50 flex w-[320px] flex-col gap-2">
      {toasts.map((t) => (
        <Toast key={t.id} item={t} />
      ))}
    </div>
  )
}

function Toast({ item }: { item: AttentionItem }): ReactNode {
  const dismiss = useStore((s) => s.dismissToast)
  const [hover, setHover] = useState(false)
  // Time left; hover pauses it and leaving resumes from where it stopped.
  const left = useRef(toastMs(item.kind))
  useEffect(() => {
    if (hover) return
    const start = Date.now()
    const timer = setTimeout(() => dismiss(item.id), left.current)
    return () => {
      clearTimeout(timer)
      left.current -= Date.now() - start
    }
  }, [hover, item.id, dismiss])

  const wait = item.kind === 'attention'
  const label = chatBadge(wait ? 'waiting' : 'unread')!.label
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="pointer-events-auto flex gap-2.5 rounded-[6px] border border-line bg-panel py-2.5 pr-2 pl-2.5 shadow-lg shadow-black/30"
    >
      <span className={clsx('w-[3px] shrink-0 rounded-full', wait ? 'bg-wait' : 'bg-run')} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate font-cond text-[13px] font-medium text-ink">{item.title}</span>
          <span className={clsx('shrink-0 text-2xs font-medium', wait ? 'text-wait' : 'text-run')}>{label}</span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{item.body}</p>
        {/* The Preferências test toast has nothing behind it; a cleanup notice without a chat opens its worktree. */}
        {openTargetOf(item) && (
          <Button
            size="sm"
            className="mt-2"
            onClick={() => {
              openAttentionChat(item.sessionId, item.cwd)
              dismiss(item.id)
            }}
          >
            Abrir chat
          </Button>
        )}
      </div>
      <IconButton label="Fechar aviso" className="size-5" onClick={() => dismiss(item.id)}>
        <X size={12} />
      </IconButton>
    </div>
  )
}
