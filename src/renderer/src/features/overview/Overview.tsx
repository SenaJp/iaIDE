import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { type ReactNode, useState } from 'react'
import type { LiveStatus } from '@shared/types'
import { Dialog, STATE_LABEL, Tabs, stateColor } from '../../components/ui'
import { call } from '../../lib/api'
import { ago, basename } from '../../lib/format'
import { useStore } from '../../store'
import { PageHeader } from '../config/ConfigPanel'
import { DecisionsPanel } from '../decisions/DecisionsPanel'
import { SessionDetail } from '../sessions/SessionDetail'
import { SessionsList } from '../sessions/SessionsList'
import { openChatMenu } from '../sessions/sessionMenu'
import { UsagePanel } from '../usage/UsagePanel'

type Side = 'recent' | 'decisions'

export function Overview(): ReactNode {
  const [session, setSession] = useState<string | null>(null)
  const [side, setSide] = useState<Side>('recent')
  const live = useStore(useShallow((s) => Object.values(s.live).filter((l) => l.state === 'running' || l.state === 'waiting')))

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Visão geral" sub="Todas as conversas do Claude nesta máquina, dentro e fora dos projetos." />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-h-0 overflow-y-auto">
          {live.length > 0 && <LiveNow list={live} onOpen={setSession} />}
          <UsagePanel breakdown="project" onOpenSession={setSession} />
        </div>
        <aside className="flex min-h-0 flex-col border-l border-line bg-panel">
          <Tabs<Side>
            value={side}
            onChange={setSide}
            tabs={[
              { id: 'recent', label: 'Conversas recentes' },
              { id: 'decisions', label: 'Decisões' }
            ]}
          />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {side === 'recent' ? (
              <SessionsList filter={{ limit: 60 }} onOpen={setSession} showCwd />
            ) : (
              <DecisionsPanel filter={{}} showCwd onOpenSession={setSession} />
            )}
          </div>
        </aside>
      </div>
      <Dialog open={!!session} onClose={() => setSession(null)} title="Conversa" width={760}>
        <div className="-m-4 h-[60vh]">{session && <SessionDetail sessionId={session} onBack={() => setSession(null)} />}</div>
      </Dialog>
    </div>
  )
}

function LiveNow({ list, onOpen }: { list: LiveStatus[]; onOpen: (id: string) => void }): ReactNode {
  return (
    <section className="border-b border-line px-4 py-3">
      <h3 className="mb-2 text-xs font-medium text-ink-muted">Em andamento</h3>
      <ul className="grid grid-cols-2 gap-2">
        {[...list]
          .sort((a, b) => Number(b.state === 'waiting') - Number(a.state === 'waiting') || b.at - a.at)
          .map((l) => (
            <li key={l.sessionId}>
              <button
                onClick={() => onOpen(l.sessionId)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  void call('sessions:get', l.sessionId)
                    .catch(() => null)
                    .then((s) => openChatMenu({ sessionId: l.sessionId, cwd: l.cwd, ptyId: null, indexed: s !== null, pinned: s?.pinnedAt != null }))
                }}
                className="flex w-full items-stretch gap-2 rounded-[4px] bg-raised py-2 pr-3 text-left hover:bg-line">
                <span className={clsx('w-[3px] rounded-full', stateColor(l.state), l.state === 'waiting' && 'pulse-wait')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-cond text-[13px] font-medium">{basename(l.cwd)}</span>
                  <span className={clsx('text-2xs', l.state === 'waiting' ? 'text-wait' : 'text-run')}>
                    {l.state === 'running' && l.lastTool ? l.lastTool : STATE_LABEL[l.state]}
                  </span>
                </span>
                <span className="num self-center text-2xs text-ink-faint">{ago(l.at)}</span>
              </button>
            </li>
          ))}
      </ul>
    </section>
  )
}
