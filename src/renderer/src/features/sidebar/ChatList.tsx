import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Pin, PinOff, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { type ChatCardView, type ChatEntry, chatCard, chatEntries } from '@shared/chats'
import { call, useQuery } from '../../lib/api'
import { ago } from '../../lib/format'
import { useStore, worktreePaths } from '../../store'
import { type ChatRef, deleteChat, openChat, openChatMenu } from '../sessions/sessionMenu'

const RECENT_MS = 15 * 60_000
const LIMIT = 6

const EDGE: Record<NonNullable<ChatCardView['edge']>, string> = { wait: 'bg-wait pulse-wait', unread: 'bg-run', run: 'bg-run', idle: 'bg-ink-faint/60' }
const TONE: Record<NonNullable<ChatCardView['tone']>, string> = { wait: 'font-medium text-wait', run: 'text-run', idle: 'text-ink-faint' }

/** Chat cards of a worktree; which chats and in what order comes from `chatEntries`, what each card says from `chatCard`. */
export function ChatList({ path, active }: { path: string; active: boolean }): ReactNode {
  const open = useStore(useShallow((s) => s.terminals.filter((t) => t.cwd === path && t.mode !== 'shell' && t.sessionId)))
  const activePty = useStore((s) => (s.view.kind === 'worktree' && s.view.path === path ? (s.activePty[path] ?? null) : null))
  const live = useStore((s) => s.live)
  const seen = useStore((s) => s.seen)
  const runningOnly = useStore((s) => s.prefs.sidebarRunningOnly)
  const worktrees = useStore(useShallow((s) => worktreePaths(s.worktrees)))
  const [editing, setEditing] = useState<string | null>(null)
  const q = useQuery(() => call('sessions:list', { worktreePath: path, limit: LIMIT, pinnedFirst: true, sidebar: true }), [path], { refreshOn: 'index' })

  // With the running-only filter, the chat of the tab on screen stays listed after it is seen.
  const keep = open.find((t) => t.ptyId === activePty)?.sessionId ?? null
  const chats = chatEntries({
    sessions: q.data ?? [],
    open: open.map((t) => ({ sessionId: t.sessionId!, ptyId: t.ptyId })),
    live,
    seen,
    active,
    runningOnly: runningOnly ? { path, worktrees, keep } : undefined
  })
  if (!chats.length) return null

  const ref = (c: ChatEntry): ChatRef => ({ sessionId: c.sessionId, cwd: path, ptyId: c.ptyId, indexed: c.indexed, pinned: c.pinned })
  const select = (c: ChatEntry): void => openChat(ref(c))

  async function pin(c: ChatEntry, pinned: boolean): Promise<void> {
    await call('sessions:pin', c.sessionId, pinned)
    q.reload()
  }

  async function remove(c: ChatEntry): Promise<void> {
    if (await deleteChat(ref(c))) q.reload()
  }

  async function rename(c: ChatEntry, title: string): Promise<void> {
    setEditing(null)
    if (title.trim() === c.title) return
    await call('sessions:rename', c.sessionId, title)
    q.reload()
  }

  const menu = (c: ChatEntry): Promise<void> => openChatMenu(ref(c), { onRename: () => setEditing(c.sessionId), onChanged: q.reload })

  return (
    <ul className="mt-1 mb-1.5 ml-[11px] space-y-1 pl-1">
      {chats.map((c) => {
        const v = chatCard(c, live[c.sessionId], activePty, ago)
        const recent = c.ptyId !== null || Date.now() - c.lastAt < RECENT_MS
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
              title={[c.title, v.status, !c.ptyId && 'Retomar conversa'].filter(Boolean).join('\n')}
              className={clsx(
                'group/chat relative flex w-full cursor-default flex-col gap-1 overflow-hidden rounded-[6px] border py-1.5 pr-1.5 pl-3 text-left transition-colors',
                c.pending === 'waiting'
                  ? 'border-wait/40 bg-wait/10 hover:bg-wait/15'
                  : v.active
                    ? 'border-line bg-raised'
                    : 'border-line-soft bg-ground/40 hover:border-line hover:bg-raised/60'
              )}
            >
              <span className={clsx('absolute top-1.5 bottom-1.5 left-1 w-[3px] rounded-full', v.edge ? EDGE[v.edge] : 'bg-transparent')} />
              <span className="flex items-start gap-1">
                {editing === c.sessionId ? (
                  <input
                    autoFocus
                    defaultValue={c.title}
                    aria-label="Nome da conversa"
                    className="min-w-0 flex-1 rounded-[3px] border border-focus bg-ground px-1 text-[12.5px] text-ink outline-none"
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
                    className={clsx(
                      'line-clamp-2 min-w-0 flex-1 text-[12.5px] leading-[1.35] break-words',
                      c.pending === 'unread' ? 'font-semibold text-ink' : v.active || c.pending ? 'font-medium text-ink' : recent ? 'text-ink/90' : 'text-ink-muted'
                    )}
                    onDoubleClick={() => c.indexed && setEditing(c.sessionId)}
                  >
                    {c.title}
                  </span>
                )}
                {c.pinned && <Pin size={10} className="mt-[3px] shrink-0 text-ink-faint" aria-label="Fixada" />}
              </span>
              <span className="flex h-5 items-center gap-1.5 text-[11px] leading-none">
                {v.status && <span className={clsx('min-w-0 truncate', v.tone && TONE[v.tone])}>{v.status}</span>}
                <span className={clsx('num ml-auto shrink-0 text-[10.5px] text-ink-faint', c.indexed && 'group-hover/chat:hidden')}>{v.time}</span>
                {c.indexed && editing !== c.sessionId && (
                  <span className="ml-auto hidden shrink-0 items-center group-hover/chat:flex">
                    <ChatAction label={c.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => void pin(c, !c.pinned)}>
                      {c.pinned ? <PinOff size={11} /> : <Pin size={11} />}
                    </ChatAction>
                    <ChatAction label="Apagar conversa" danger onClick={() => void remove(c)}>
                      <Trash2 size={11} />
                    </ChatAction>
                  </span>
                )}
              </span>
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
