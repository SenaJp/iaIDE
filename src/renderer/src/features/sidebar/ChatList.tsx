import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Pin, PinOff, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { type Pending, chatBadge, chatVisible, pendingOf, sortChats } from '@shared/attention'
import { call, useQuery } from '../../lib/api'
import { ago } from '../../lib/format'
import { useStore } from '../../store'
import { stateColor } from '../../components/ui'
import { type ChatRef, deleteChat, openChat, openChatMenu } from '../sessions/sessionMenu'

const RECENT_MS = 15 * 60_000
const LIMIT = 6

interface Chat {
  sessionId: string
  title: string
  lastAt: number
  ptyId: string | null
  pinned: boolean
  /** Has a transcript in the index (pin/rename/delete only apply then). */
  indexed: boolean
  pending: Pending
}

/**
 * Chats of a worktree: waiting, unread, pinned, then by last interaction (transcript writes + live hook events), newest first.
 * Open tabs, pinned and pending chats are always listed; other past conversations only for the worktree being viewed.
 */
export function ChatList({ path, active }: { path: string; active: boolean }): ReactNode {
  const open = useStore(useShallow((s) => s.terminals.filter((t) => t.cwd === path && t.mode !== 'shell' && t.sessionId)))
  const activePty = useStore((s) => (s.view.kind === 'worktree' && s.view.path === path ? (s.activePty[path] ?? null) : null))
  const live = useStore((s) => s.live)
  const seen = useStore((s) => s.seen)
  const [editing, setEditing] = useState<string | null>(null)
  const q = useQuery(() => call('sessions:list', { worktreePath: path, limit: LIMIT, pinnedFirst: true }), [path], { refreshOn: 'index' })

  const byId = new Map<string, Chat>()
  const pendingFor = (id: string): Pending => pendingOf(live[id], seen[id])
  for (const s of q.data ?? []) {
    const pinned = s.pinnedAt !== null
    if (!chatVisible({ active, pinned, open: open.some((t) => t.sessionId === s.id), pending: pendingFor(s.id) })) continue
    byId.set(s.id, { sessionId: s.id, title: s.title, lastAt: s.lastAt, ptyId: null, pinned, indexed: true, pending: pendingFor(s.id) })
  }
  for (const t of open) {
    const id = t.sessionId!
    // A chat that has not written its transcript yet (e.g. right after /clear) is the newest one.
    const base = byId.get(id) ?? { sessionId: id, title: 'Nova conversa', lastAt: Number.MAX_SAFE_INTEGER, pinned: false, indexed: false, pending: pendingFor(id) }
    byId.set(id, { ...base, ptyId: t.ptyId })
  }
  const chats = sortChats(
    [...byId.values()].map((c) => ({ ...c, lastAt: c.lastAt === Number.MAX_SAFE_INTEGER ? c.lastAt : Math.max(c.lastAt, live[c.sessionId]?.at ?? 0) }))
  )
  if (!chats.length) return null

  const ref = (c: Chat): ChatRef => ({ sessionId: c.sessionId, cwd: path, ptyId: c.ptyId, indexed: c.indexed, pinned: c.pinned })
  const select = (c: Chat): void => openChat(ref(c))

  async function pin(c: Chat, pinned: boolean): Promise<void> {
    await call('sessions:pin', c.sessionId, pinned)
    q.reload()
  }

  async function remove(c: Chat): Promise<void> {
    if (await deleteChat(ref(c))) q.reload()
  }

  async function rename(c: Chat, title: string): Promise<void> {
    setEditing(null)
    if (title.trim() === c.title) return
    await call('sessions:rename', c.sessionId, title)
    q.reload()
  }

  const menu = (c: Chat): Promise<void> => openChatMenu(ref(c), { onRename: () => setEditing(c.sessionId), onChanged: q.reload })

  return (
    <ul className="mt-px mb-1 ml-[11px] border-l border-line-soft pl-1.5">
      {chats.map((c) => {
        const state = live[c.sessionId]?.state
        const recent = c.ptyId !== null || Date.now() - c.lastAt < RECENT_MS
        const badge = chatBadge(c.pending)
        return (
          <li key={c.sessionId}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => editing !== c.sessionId && select(c)}
              onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && select(c)}
              onContextMenu={(e) => {
                e.preventDefault()
                void menu(c)
              }}
              title={[c.title, badge?.label, !c.ptyId && 'Retomar conversa'].filter(Boolean).join('\n')}
              className={clsx(
                'group/chat flex h-6 w-full cursor-default items-center gap-1.5 rounded-[4px] px-1.5 text-left text-[12px]',
                // Waiting: amber tint and a 2px amber edge (inset, so the text does not shift).
                c.pending === 'waiting'
                  ? 'bg-wait/15 text-ink shadow-[inset_2px_0_0_var(--color-wait)] hover:bg-wait/25'
                  : c.ptyId && c.ptyId === activePty
                    ? 'bg-raised text-ink'
                    : recent || c.pending
                      ? 'text-ink/90 hover:bg-raised/50'
                      : 'text-ink-faint hover:bg-raised/50 hover:text-ink-muted'
              )}
            >
              <span
                className={clsx(
                  'size-1.5 shrink-0 rounded-full',
                  c.pending === 'waiting'
                    ? 'bg-wait'
                    : c.pending === 'unread'
                      ? 'bg-run'
                      : c.ptyId
                        ? stateColor(state && state !== 'exited' ? state : 'idle')
                        : 'bg-transparent',
                  state === 'waiting' && 'pulse-wait'
                )}
              />
              {editing === c.sessionId ? (
                <input
                  autoFocus
                  defaultValue={c.title}
                  aria-label="Nome da conversa"
                  className="min-w-0 flex-1 rounded-[3px] border border-focus bg-ground px-1 text-[12px] text-ink outline-none"
                  onFocus={(e) => e.target.select()}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => void rename(c, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') setEditing(null)
                  }}
                />
              ) : (
                <span
                  className={clsx('min-w-0 flex-1 truncate', c.pending === 'unread' ? 'font-semibold text-ink' : (recent || c.pending) && 'font-medium')}
                  onDoubleClick={() => c.indexed && setEditing(c.sessionId)}>
                  {c.title}
                </span>
              )}
              {c.pinned && <Pin size={10} className="shrink-0 text-ink-faint group-hover/chat:hidden" aria-label="Fixada" />}
              {badge ? (
                <span
                  className={clsx(
                    'shrink-0 rounded-[3px] px-1 text-[10px] leading-4 font-medium group-hover/chat:hidden',
                    badge.tone === 'wait' ? 'bg-wait/20 text-wait' : 'text-run'
                  )}
                >
                  {badge.label}
                </span>
              ) : (
                <span className="num shrink-0 text-[10px] text-ink-faint group-hover/chat:hidden">
                  {c.lastAt === Number.MAX_SAFE_INTEGER ? 'nova' : ago(c.lastAt)}
                </span>
              )}
              {c.indexed && editing !== c.sessionId && (
                <span className="hidden shrink-0 items-center group-hover/chat:flex">
                  <ChatAction label={c.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => void pin(c, !c.pinned)}>
                    {c.pinned ? <PinOff size={11} /> : <Pin size={11} />}
                  </ChatAction>
                  <ChatAction label="Apagar conversa" danger onClick={() => void remove(c)}>
                    <Trash2 size={11} />
                  </ChatAction>
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function ChatAction({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: ReactNode }): ReactNode {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={clsx('flex size-5 items-center justify-center rounded-[3px] text-ink-faint hover:bg-panel', danger ? 'hover:text-err' : 'hover:text-ink')}
    >
      {children}
    </button>
  )
}
