import clsx from 'clsx'
import { MessageSquare, Pin, PinOff, Trash2 } from 'lucide-react'
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { type ChatCardView, chatCard } from '@shared/chats'
import type { ChatGroup, ProjectChat } from '@shared/projectView'
import type { LiveStatus, ProjectLayout } from '@shared/types'
import { Button } from '../../components/ui'
import { ago } from '../../lib/format'
import { ChatAction, EDGE, RenameInput, TONE, type useChatActions } from '../sessions/chatCardParts'

type Actions = ReturnType<typeof useChatActions>

interface Props {
  groups: ChatGroup<ProjectChat>[]
  layout: ProjectLayout
  live: Record<string, LiveStatus>
  /** Branch shown for a chat's worktree; null hides it (one worktree is filtered). */
  branchOf: ((owner: string | null) => string | null) | null
  actions: Actions
  rest: number
  onMore: () => void
}

/** The project's chats in groups ("Em andamento", "Hoje"…), as a grid of cards or a list of rows. */
export function ChatGrid({ groups, layout, live, branchOf, actions, rest, onMore }: Props): ReactNode {
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h2 className="mb-2 flex items-baseline gap-2 font-cond text-[13px] font-semibold text-ink-muted">
            {g.label}
            <span className="num text-2xs font-normal text-ink-faint">{g.chats.length}</span>
          </h2>
          {layout === 'grid' ? (
            <ul className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(248px,1fr))]">
              {g.chats.map((c) => (
                <li key={c.sessionId} className="flex">
                  <ChatTile c={c} view={chatCard(c, live[c.sessionId], null, ago)} branch={branchOf?.(c.owner) ?? null} actions={actions} />
                </li>
              ))}
            </ul>
          ) : (
            <ul className="overflow-hidden rounded-[6px] border border-line-soft">
              {g.chats.map((c) => (
                <li key={c.sessionId} className="border-b border-line-soft last:border-b-0">
                  <ChatRow c={c} view={chatCard(c, live[c.sessionId], null, ago)} branch={branchOf?.(c.owner) ?? null} actions={actions} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {rest > 0 && (
        <div className="flex justify-center pb-2">
          <Button onClick={onMore}>Mostrar mais ({rest} restantes)</Button>
        </div>
      )}
    </div>
  )
}

/** Keyboard and pointer handlers shared by a card and a row. */
function chatProps(c: ProjectChat, v: ChatCardView, actions: Actions) {
  return {
    role: 'button',
    tabIndex: 0,
    onClick: () => actions.select(c),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' && e.target === e.currentTarget) actions.select(c)
    },
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      void actions.menu(c)
    },
    title: [c.title, v.status, !c.ptyId && 'Retomar conversa'].filter(Boolean).join('\n')
  }
}

function titleClass(c: ProjectChat): string {
  return c.pending === 'unread' ? 'font-semibold text-ink' : c.pending || c.inProgress ? 'font-medium text-ink' : 'text-ink/90'
}

function HoverActions({ c, actions }: { c: ProjectChat; actions: Actions }): ReactNode {
  return (
    <span className="hidden shrink-0 items-center group-hover/chat:flex group-focus-within/chat:flex">
      <ChatAction label={c.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => void actions.pin(c, !c.pinned)}>
        {c.pinned ? <PinOff size={11} /> : <Pin size={11} />}
      </ChatAction>
      <ChatAction label="Apagar conversa" danger onClick={() => void actions.remove(c)}>
        <Trash2 size={11} />
      </ChatAction>
    </span>
  )
}

function Title({ c, actions, className }: { c: ProjectChat; actions: Actions; className: string }): ReactNode {
  if (actions.editing === c.sessionId) return <RenameInput title={c.title} onDone={(t) => void actions.rename(c, t)} onCancel={actions.cancelRename} />
  return (
    <span className={clsx('min-w-0 flex-1 break-words', titleClass(c), className)} onDoubleClick={() => actions.startRename(c)}>
      {c.title}
    </span>
  )
}

function ChatTile({ c, view: v, branch, actions }: { c: ProjectChat; view: ChatCardView; branch: string | null; actions: Actions }): ReactNode {
  return (
    <div
      {...chatProps(c, v, actions)}
      className={clsx(
        'group/chat relative flex min-h-[96px] w-full cursor-default flex-col gap-2 rounded-[6px] border py-2.5 pr-2.5 pl-4 text-left transition-colors duration-150',
        c.pending === 'waiting' ? 'border-wait/40 bg-wait/10 hover:bg-wait/15' : 'border-line-soft bg-panel/60 hover:border-line hover:bg-raised/60'
      )}
    >
      <span className={clsx('absolute top-2.5 bottom-2.5 left-1.5 w-[3px] rounded-full', v.edge ? EDGE[v.edge] : 'bg-transparent')} />
      <span className="flex items-start gap-1">
        <Title c={c} actions={actions} className="line-clamp-3 text-[13px] leading-[1.4]" />
        {c.pinned && <Pin size={11} className="mt-[3px] shrink-0 text-ink-faint" aria-label="Fixada" />}
      </span>
      {v.status && <span className={clsx('truncate text-[11.5px] leading-none', v.tone && TONE[v.tone])}>{v.status}</span>}
      <span className="mt-auto flex h-5 items-center gap-2 text-[11px] text-ink-faint">
        {branch && <span className="min-w-0 truncate font-mono text-[10.5px]">{branch}</span>}
        {c.messageCount !== null && (
          <span className="num flex shrink-0 items-center gap-0.5" title={`${c.messageCount} mensagens`}>
            <MessageSquare size={10} /> {c.messageCount}
          </span>
        )}
        <span className={clsx('num ml-auto shrink-0', c.indexed && 'group-hover/chat:hidden group-focus-within/chat:hidden')}>{v.time}</span>
        {c.indexed && actions.editing !== c.sessionId && (
          <span className="ml-auto">
            <HoverActions c={c} actions={actions} />
          </span>
        )}
      </span>
    </div>
  )
}

function ChatRow({ c, view: v, branch, actions }: { c: ProjectChat; view: ChatCardView; branch: string | null; actions: Actions }): ReactNode {
  return (
    <div
      {...chatProps(c, v, actions)}
      className={clsx(
        'group/chat flex h-9 w-full cursor-default items-center gap-3 px-3 text-left text-[12.5px] transition-colors duration-150',
        c.pending === 'waiting' ? 'bg-wait/10 hover:bg-wait/15' : 'hover:bg-raised/60'
      )}
    >
      <span className={clsx('size-2 shrink-0 rounded-full', v.edge ? EDGE[v.edge] : 'bg-transparent')} />
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <Title c={c} actions={actions} className="truncate" />
        {c.pinned && <Pin size={10} className="shrink-0 text-ink-faint" aria-label="Fixada" />}
      </span>
      {branch && <span className="w-36 shrink-0 truncate font-mono text-[10.5px] text-ink-faint">{branch}</span>}
      <span className={clsx('w-44 shrink-0 truncate text-[11.5px]', v.tone ? TONE[v.tone] : 'text-ink-faint')}>{v.status}</span>
      <span className="num w-12 shrink-0 text-right text-[11px] text-ink-faint" title={c.messageCount !== null ? `${c.messageCount} mensagens` : undefined}>
        {c.messageCount ?? ''}
      </span>
      <span className="flex w-16 shrink-0 justify-end text-[11px] text-ink-faint">
        <span className={clsx('num', c.indexed && 'group-hover/chat:hidden group-focus-within/chat:hidden')}>{v.time}</span>
        {c.indexed && actions.editing !== c.sessionId && <HoverActions c={c} actions={actions} />}
      </span>
    </div>
  )
}
