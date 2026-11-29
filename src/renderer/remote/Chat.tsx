import { type ReactNode, useState } from 'react'
import { groupTabs } from '@shared/remote'
import { Conversation } from './Conversation'
import type { RemoteState } from './types'
import { Header, Status } from './ui'

export type ChatTab = 'conversa' | 'terminal'

/** One chat: Conversa and Terminal tabs; the input bar drives the PTY from either. */
export function Chat({ state, ptyId, reloadKey, onBack, terminal, input }: { state: RemoteState; ptyId: string; reloadKey: number; onBack: () => void; terminal?: ReactNode; input?: ReactNode }): ReactNode {
  const [tab, setTab] = useState<ChatTab>('conversa')
  const info = groupTabs(state.ptys, state.projects, state.worktrees, state.live)
    .flatMap((g) => g.tabs)
    .find((t) => t.ptyId === ptyId)
  const pty = state.ptys.find((p) => p.ptyId === ptyId)
  return (
    <div className="flex h-full flex-col">
      <Header title={info?.title ?? pty?.title ?? 'Chat'} back={{ label: 'Chats', onClick: onBack }} right={<Status status={info?.status ?? null} />} />
      <div className="safe-x flex shrink-0 gap-1 border-b border-line bg-panel pb-1" role="tablist">
        {(['conversa', 'terminal'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`flex-1 rounded-[8px] py-1.5 text-[14px] ${tab === t ? 'bg-raised text-ink' : 'text-ink-muted'}`}
            onClick={() => setTab(t)}
          >
            {t === 'conversa' ? 'Conversa' : 'Terminal'}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">{tab === 'conversa' ? <Conversation sessionId={pty?.sessionId ?? null} reloadKey={reloadKey} /> : terminal}</div>
      {input}
    </div>
  )
}
