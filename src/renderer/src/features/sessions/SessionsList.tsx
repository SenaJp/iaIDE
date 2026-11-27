import clsx from 'clsx'
import { Bot, GitPullRequest, Network } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SessionSummary } from '@shared/types'
import { liveLabel } from '@shared/waitReason'
import { Empty, ErrorNote, TokenBar, stateColor } from '../../components/ui'
import { call, useQuery } from '../../lib/api'
import { ago, basename, shortModel, tokens, usd } from '../../lib/format'
import { useStore } from '../../store'
import { openChatMenu } from './sessionMenu'

export function SessionsList({
  filter,
  onOpen,
  showCwd
}: {
  filter: { worktreePath?: string; projectId?: string; limit?: number }
  onOpen: (id: string) => void
  showCwd?: boolean
}): ReactNode {
  const q = useQuery(() => call('sessions:list', filter), [filter.worktreePath, filter.projectId, filter.limit], { refreshOn: 'index' })
  if (q.error) return <div className="p-4"><ErrorNote>{q.error}</ErrorNote></div>
  if (q.data && !q.data.length) {
    return (
      <Empty title="Nenhuma conversa nesta demanda ainda">
        Inicie o Claude no terminal ao lado. A conversa aparece aqui assim que a primeira mensagem for gravada.
      </Empty>
    )
  }
  return (
    <ul>
      {(q.data ?? []).map((s) => (
        <SessionRow key={s.id} s={s} onOpen={() => onOpen(s.id)} showCwd={showCwd} />
      ))}
    </ul>
  )
}

export function SessionCost({ s }: { s: Pick<SessionSummary, 'costUsd' | 'cliCostUsd'> }): ReactNode {
  // The CLI's own `cost-state` includes side requests not present in the transcript, so prefer it.
  const v = s.cliCostUsd && s.cliCostUsd > s.costUsd ? s.cliCostUsd : s.costUsd
  return <span title={s.cliCostUsd ? `CLI: ${usd(s.cliCostUsd)} · calculado: ${usd(s.costUsd)}` : 'Calculado a partir do transcript'}>{usd(v)}</span>
}

function SessionRow({ s, onOpen, showCwd }: { s: SessionSummary; onOpen: () => void; showCwd?: boolean }): ReactNode {
  const live = useStore((st) => st.live[s.id])
  const state = live && live.state !== 'exited' ? live.state : null
  return (
    <li>
      <button
        onClick={onOpen}
        onContextMenu={(e) => {
          e.preventDefault()
          void openChatMenu({ sessionId: s.id, cwd: s.cwd, ptyId: null, indexed: true, pinned: s.pinnedAt !== null })
        }}
        className="block w-full border-b border-line-soft px-4 py-2.5 text-left hover:bg-raised/40">
        <div className="flex items-start gap-2">
          {state && (
            <span className={clsx('mt-1.5 size-1.5 shrink-0 rounded-full', stateColor(state), state === 'waiting' && 'pulse-wait')} title={liveLabel(live)?.text} />
          )}
          <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug">{s.title}</span>
          {s.background && (
            <span className="mt-0.5 shrink-0 rounded-[3px] bg-line-soft px-1 text-[10px] text-ink-faint" title="Sessão que o Claude Code abriu sozinho em background">
              background
            </span>
          )}
          <span className="num shrink-0 text-xs font-medium">
            <SessionCost s={s} />
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-3 text-2xs text-ink-faint">
          <span className="num">{ago(s.lastAt)}</span>
          {showCwd && <span className="truncate font-mono">{basename(s.cwd)}</span>}
          {s.gitBranch && !showCwd && <span className="truncate font-mono">{s.gitBranch}</span>}
          <span className="num">{tokens(s.input + s.output + s.cacheRead + s.cacheWrite)} tok</span>
          {s.subagentCount > 0 && (
            <span className="num flex items-center gap-1" title="Subagents">
              <Network size={11} /> {s.subagentCount}
            </span>
          )}
          {s.prUrl && <GitPullRequest size={11} aria-label="PR aberto" />}
          <span className="ml-auto flex items-center gap-1 truncate">
            <Bot size={11} />
            {s.models.map(shortModel).join(', ') || '—'}
          </span>
        </div>
        <div className="mt-1.5">
          <TokenBar mix={s} height={3} />
        </div>
      </button>
    </li>
  )
}
