import clsx from 'clsx'
import { Bell, BellRing, FolderMinus, MessageSquareText } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type AttentionItem, inboxClick, unreadCount } from '@shared/attention'
import { Button, IconButton } from '../../components/ui'
import { ago } from '../../lib/format'
import { useStore } from '../../store'
import { openAttentionChat } from './useAttention'

const WIDTH = 320

/** Bell in the sidebar header: unread count and the history of attention events. */
export function NotificationCenter(): ReactNode {
  const inbox = useStore((s) => s.inbox)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const unread = unreadCount(inbox)

  useEffect(() => {
    if (!pos) return
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setPos(null)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPos(null)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [pos])

  function toggle(el: HTMLElement): void {
    if (pos) return setPos(null)
    // Fixed, so the popover is not clipped by the narrow sidebar panel.
    const r = el.getBoundingClientRect()
    setPos({ top: r.bottom + 6, left: Math.max(8, r.left - 8) })
  }

  function open(item: AttentionItem): void {
    if (inboxClick(item) === 'read') return useStore.getState().readInboxItem(item.id)
    openAttentionChat(item.sessionId, item.cwd)
    if (item.sessionId) useStore.getState().readInbox(item.sessionId)
    else useStore.getState().readInboxItem(item.id)
    setPos(null)
  }

  return (
    <div ref={ref} className="no-drag relative flex items-center">
      <IconButton label="Notificações" aria-expanded={pos !== null} className={clsx('relative', pos && 'bg-raised text-ink')} onClick={(e) => toggle(e.currentTarget)}>
        <Bell size={14} />
        {unread > 0 && (
          <span className="num absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-wait px-[3px] text-[9px] leading-none font-semibold text-ground">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </IconButton>
      {pos && (
        <div
          role="dialog"
          aria-label="Notificações"
          className="no-drag fixed z-50 flex max-h-[420px] flex-col rounded-[6px] border border-line bg-popover shadow-lg shadow-black/30"
          style={{ top: pos.top, left: pos.left, width: WIDTH }}
        >
          <div className="flex items-center justify-between border-b border-line-soft px-3 py-2">
            <span className="text-xs font-medium text-ink">Notificações</span>
            {unread > 0 && <span className="num text-2xs text-ink-faint">{unread} não lidas</span>}
          </div>
          {inbox.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-faint">Nenhuma notificação</p>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto p-1">
              {inbox.map((x) => (
                <li key={x.id}>
                  <InboxItem item={x} onOpen={() => open(x)} />
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-end gap-1 border-t border-line-soft px-2 py-1.5">
            <Button size="sm" variant="ghost" disabled={unread === 0} onClick={() => useStore.getState().markAllRead()}>
              Marcar todas como lidas
            </Button>
            <Button size="sm" variant="ghost" disabled={inbox.length === 0} onClick={() => useStore.getState().clearInbox()}>
              Limpar
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function InboxItem({ item, onOpen }: { item: AttentionItem; onOpen: () => void }): ReactNode {
  const wait = item.kind === 'attention'
  const Icon = wait ? BellRing : item.kind === 'cleanup' ? FolderMinus : MessageSquareText
  return (
    <button onClick={onOpen} className={clsx('flex w-full gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-raised', !item.read && 'bg-raised/50')}>
      <Icon size={13} className={clsx('mt-0.5 shrink-0', wait ? 'text-wait' : item.kind === 'cleanup' ? 'text-ink-muted' : 'text-run', item.read && 'opacity-50')} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={clsx('min-w-0 flex-1 truncate text-xs', item.read ? 'text-ink-muted' : 'font-semibold text-ink')}>{item.title}</span>
          <span className="num shrink-0 text-[10px] text-ink-faint">{ago(item.at)}</span>
        </span>
        <span className={clsx('line-clamp-2 text-2xs', item.read ? 'text-ink-faint' : 'text-ink-muted')}>{item.body}</span>
      </span>
      {!item.read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-wait" aria-label="Não lida" />}
    </button>
  )
}
