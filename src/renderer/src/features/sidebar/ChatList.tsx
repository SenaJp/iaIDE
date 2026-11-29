import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Pin, PinOff, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { type ChatEntry, chatCard, chatEntries } from '@shared/chats'
import { call, useQuery } from '../../lib/api'
import { ago } from '../../lib/format'
import { useStore, worktreePaths } from '../../store'
import { ChatAction, EDGE, RenameInput, TONE, useChatActions } from '../sessions/chatCardParts'
import type { ChatRef } from '../sessions/sessionMenu'

const RECENT_MS = 15 * 60_000
const LIMIT = 6

/** Chat cards of a worktree; which chats and in what order comes from `chatEntries`, what each card says from `chatCard`. */
export function ChatList({ path, active }: { path: string; active: boolean }): ReactNode {
  const open = useStore(useShallow((s) => s.terminals.filter((t) => t.cwd === path && t.mode !== 'shell' && t.sessionId)))
  const activePty = useStore((s) => (s.view.kind === 'worktree' && s.view.path === path ? (s.activePty[path] ?? null) : null))
  const live = useStore((s) => s.live)
  const seen = useStore((s) => s.seen)
  const runningOnly = useStore((s) => s.prefs.sidebarRunningOnly)
  const worktrees = useStore(useShallow((s) => worktreePaths(s.worktrees)))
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
  const { editing, startRename, cancelRename, select, pin, remove, rename, menu } = useChatActions(ref, q.reload)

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
              onClick={() => select(c)}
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
                  <RenameInput title={c.title} onDone={(t) => void rename(c, t)} onCancel={cancelRename} />
                ) : (
                  <span
                    className={clsx(
                      'line-clamp-2 min-w-0 flex-1 text-[12.5px] leading-[1.35] break-words',
                      c.pending === 'unread' ? 'font-semibold text-ink' : v.active || c.pending ? 'font-medium text-ink' : recent ? 'text-ink/90' : 'text-ink-muted'
                    )}
                    onDoubleClick={() => startRename(c)}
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
