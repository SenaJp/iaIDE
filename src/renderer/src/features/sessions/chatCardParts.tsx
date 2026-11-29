import clsx from 'clsx'
import { type ReactNode, useState } from 'react'
import type { ChatCardView, ChatEntry } from '@shared/chats'
import { call } from '../../lib/api'
import { type ChatRef, deleteChat, openChat, openChatMenu } from './sessionMenu'

/** Card left edge and status text colors, by `chatCard`'s `edge` and `tone`. */
export const EDGE: Record<NonNullable<ChatCardView['edge']>, string> = { wait: 'bg-wait pulse-wait', unread: 'bg-run', run: 'bg-run', idle: 'bg-ink-faint/60' }
export const TONE: Record<NonNullable<ChatCardView['tone']>, string> = { wait: 'font-medium text-wait', run: 'text-run', idle: 'text-ink-faint' }

/** A small hover action on a chat card; its click does not open the chat. */
export function ChatAction({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: ReactNode }): ReactNode {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className={clsx('flex size-5 items-center justify-center rounded-[3px] text-ink-faint hover:bg-panel', danger ? 'hover:text-err' : 'hover:text-ink')}
    >
      {children}
    </button>
  )
}

/** Inline editor of a chat's name: Enter or leaving saves, Esc cancels. */
export function RenameInput({ title, onDone, onCancel, className }: { title: string; onDone: (title: string) => void; onCancel: () => void; className?: string }): ReactNode {
  return (
    <input
      autoFocus
      defaultValue={title}
      aria-label="Nome da conversa"
      className={clsx('min-w-0 flex-1 rounded-[3px] border border-focus bg-ground px-1 text-[12.5px] text-ink outline-none', className)}
      onFocus={(e) => e.target.select()}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => onDone(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') onCancel()
      }}
    />
  )
}

/** Open, pin, delete, rename and the context menu of chat cards, with the one being renamed; `reload` re-fetches the list after a change. */
export function useChatActions(ref: (c: ChatEntry) => ChatRef, reload: () => void) {
  const [editing, setEditing] = useState<string | null>(null)
  return {
    editing,
    startRename: (c: ChatEntry) => c.indexed && setEditing(c.sessionId),
    cancelRename: () => setEditing(null),
    select: (c: ChatEntry) => editing !== c.sessionId && openChat(ref(c)),
    pin: async (c: ChatEntry, pinned: boolean) => {
      await call('sessions:pin', c.sessionId, pinned)
      reload()
    },
    remove: async (c: ChatEntry) => {
      if (await deleteChat(ref(c))) reload()
    },
    rename: async (c: ChatEntry, title: string) => {
      setEditing(null)
      if (title.trim() === c.title) return
      await call('sessions:rename', c.sessionId, title)
      reload()
    },
    menu: (c: ChatEntry) => openChatMenu(ref(c), { onRename: () => setEditing(c.sessionId), onChanged: reload })
  }
}
