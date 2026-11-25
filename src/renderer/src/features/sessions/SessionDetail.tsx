import clsx from 'clsx'
import { ArrowLeft, Bot, ChevronRight, GitPullRequest, Network, Pin, Play } from 'lucide-react'
import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { timelineMenu } from '@shared/menus'
import type { SubagentSummary, TimelineItem } from '@shared/types'
import { Button, Empty, ErrorNote, ExternalLink, IconButton, STATE_LABEL, Stat, Tabs, TokenBar, TokenLegend, stateColor } from '../../components/ui'
import { call, copyText, useQuery } from '../../lib/api'
import { clock, dateTime, duration, homePath, shortModel, tokens, usd } from '../../lib/format'
import { useStore } from '../../store'
import { DecisionsPanel } from '../decisions/DecisionsPanel'
import { openTerminal } from '../terminal/actions'
import { SessionCost } from './SessionsList'

type Tab = 'timeline' | 'subagents' | 'decisions'

export function SessionDetail({ sessionId, onBack }: { sessionId: string; onBack: () => void }): ReactNode {
  const [tab, setTab] = useState<Tab>('timeline')
  const [agent, setAgent] = useState<SubagentSummary | null>(null)
  const s = useQuery(() => call('sessions:get', sessionId), [sessionId], { refreshOn: 'index' })
  const subs = useQuery(() => call('sessions:subagents', sessionId), [sessionId], { refreshOn: 'index' })
  const live = useStore((st) => st.live[sessionId])
  const hasTerminal = useStore((st) => st.terminals.some((t) => t.sessionId === sessionId))

  useEffect(() => setAgent(null), [sessionId])

  if (s.error) return <div className="p-4"><ErrorNote>{s.error}</ErrorNote></div>
  const d = s.data
  if (!d) return null
  const state = live && live.state !== 'exited' ? live.state : null

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-line px-4 pt-3 pb-3">
        <div className="flex items-start gap-2">
          <IconButton label="Voltar para conversas" onClick={onBack} className="-ml-1.5">
            <ArrowLeft size={14} />
          </IconButton>
          <div className="min-w-0 flex-1">
            <h2 className="text-[13.5px] leading-snug font-semibold selectable">{d.title}</h2>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-2xs text-ink-faint">
              {state && (
                <span className="flex items-center gap-1.5 text-ink-muted">
                  <span className={clsx('size-1.5 rounded-full', stateColor(state), state === 'waiting' && 'pulse-wait')} />
                  {STATE_LABEL[state]}
                  {state === 'running' && live?.lastTool && <span className="font-mono">{live.lastTool}</span>}
                </span>
              )}
              <span className="num">{dateTime(d.startedAt)}</span>
              <span className="max-w-full truncate font-mono selectable" title={d.cwd}>{homePath(d.cwd)}</span>
              <span className="font-mono selectable">{d.id.slice(0, 8)}</span>
            </div>
          </div>
          <div className="flex shrink-0 gap-1">
            {d.prUrl && (
              <IconButton label="Abrir PR" onClick={() => call('shell:openUrl', d.prUrl!)}>
                <GitPullRequest size={14} />
              </IconButton>
            )}
            {!hasTerminal && d.cwd && (
              <Button size="sm" onClick={() => openTerminal(d.cwd, 'resume', d.id)}>
                <Play size={12} /> Retomar
              </Button>
            )}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-3">
          <Stat label="Custo" value={<SessionCost s={d} />} sub={d.cliCostUsd ? `calculado ${usd(d.costUsd)}` : undefined} />
          <Stat label="Tokens" value={tokens(d.input + d.output + d.cacheRead + d.cacheWrite)} sub={`${tokens(d.output)} saída`} />
          <Stat label="Ferramentas" value={d.toolCallCount} sub={`${d.messageCount} prompts`} />
          <Stat label="Duração" value={duration(d.lastAt - d.startedAt)} sub={d.models.map(shortModel).join(', ')} />
        </div>
        <div className="mt-3 space-y-1.5">
          <TokenBar mix={d} />
          <TokenLegend mix={d} format={tokens} />
        </div>
      </header>

      <Tabs<Tab>
        value={tab}
        onChange={(t) => {
          setTab(t)
          setAgent(null)
        }}
        tabs={[
          { id: 'timeline', label: 'Timeline' },
          { id: 'subagents', label: `Subagents ${subs.data?.length ? subs.data.length : ''}` },
          { id: 'decisions', label: 'Decisões' }
        ]}
      />
      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === 'timeline' && !agent && <Timeline sessionId={sessionId} onOpenAgent={(id) => setAgent(subs.data?.find((a) => a.id === id) ?? null)} />}
        {agent && (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-1 border-b border-line-soft px-3 py-1.5 text-xs text-ink-muted">
              <button className="hover:text-ink" onClick={() => setAgent(null)}>
                {tab === 'subagents' ? 'Subagents' : 'Timeline'}
              </button>
              <ChevronRight size={12} />
              <span className="truncate text-ink">{agent.description || agent.agentType}</span>
              <span className="num ml-auto">{usd(agent.costUsd)}</span>
            </div>
            <div className="min-h-0 flex-1">
              <Timeline sessionId={sessionId} agentId={agent.id} />
            </div>
          </div>
        )}
        {tab === 'subagents' && !agent && <SubagentList list={subs.data ?? []} onOpen={setAgent} />}
        {tab === 'decisions' && <DecisionsPanel filter={{ sessionId }} />}
      </div>
    </div>
  )
}

function SubagentList({ list, onOpen }: { list: SubagentSummary[]; onOpen: (a: SubagentSummary) => void }): ReactNode {
  if (!list.length) return <Empty title="Nenhum subagent nesta conversa">Quando o Claude delega trabalho com a ferramenta Agent, cada execução aparece aqui.</Empty>
  const maxCost = Math.max(...list.map((a) => a.costUsd), 1e-9)
  return (
    <ul className="h-full overflow-y-auto">
      {list.map((a) => (
        <li key={a.id}>
          <button onClick={() => onOpen(a)} className="block w-full border-b border-line-soft px-4 py-2.5 text-left hover:bg-raised/40">
            <div className="flex items-start gap-2">
              <Network size={13} className="mt-0.5 shrink-0 text-ink-muted" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px]">{a.description || a.id}</div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-2xs text-ink-faint">
                  <span className="font-mono">{a.agentType}</span>
                  <span className="num">{clock(a.startedAt)}</span>
                  <span className="num">{duration(a.lastAt - a.startedAt)}</span>
                  <span className="num">{a.toolCallCount} ferramentas</span>
                  {a.models.length > 0 && <span>{a.models.map(shortModel).join(', ')}</span>}
                </div>
                {Object.keys(a.tools).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {Object.entries(a.tools)
                      .sort((x, y) => y[1] - x[1])
                      .slice(0, 6)
                      .map(([n, c]) => (
                        <span key={n} className="rounded-[3px] bg-line-soft px-1.5 font-mono text-[10px] text-ink-muted">
                          {n} <span className="num text-ink-faint">{c}</span>
                        </span>
                      ))}
                  </div>
                )}
              </div>
              <div className="w-20 shrink-0 text-right">
                <div className="num text-xs font-medium">{usd(a.costUsd)}</div>
                <div className="num text-2xs text-ink-faint">{tokens(a.input + a.output + a.cacheRead + a.cacheWrite)}</div>
                <div className="mt-1 ml-auto h-1 rounded-full bg-tok-read" style={{ width: `${Math.max(4, (a.costUsd / maxCost) * 100)}%` }} />
              </div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Timeline({ sessionId, agentId, onOpenAgent }: { sessionId: string; agentId?: string; onOpenAgent?: (id: string) => void }): ReactNode {
  const q = useQuery(() => call('sessions:timeline', sessionId, agentId), [sessionId, agentId], { refreshOn: 'index' })
  const [showThinking, setShowThinking] = useState(false)
  const [showResults, setShowResults] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const items = useMemo(
    () => (q.data ?? []).filter((i) => (showThinking || i.kind !== 'thinking') && (showResults || i.kind !== 'tool_result' || i.isError)),
    [q.data, showThinking, showResults]
  )
  const count = q.data?.length ?? 0
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [count])

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-4 border-b border-line-soft px-4 py-1.5 text-2xs text-ink-muted">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={showThinking} onChange={(e) => setShowThinking(e.target.checked)} /> Raciocínio
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={showResults} onChange={(e) => setShowResults(e.target.checked)} /> Resultados das ferramentas
        </label>
        <span className="num ml-auto text-ink-faint">{items.length} eventos</span>
      </div>
      {q.error && <div className="p-3"><ErrorNote>{q.error}</ErrorNote></div>}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {items.map((i) => (
          <TimelineRow key={i.uuid} item={i} sessionId={sessionId} agentId={agentId} onOpenAgent={onOpenAgent} />
        ))}
        <div ref={bottom} />
      </div>
    </div>
  )
}

function TimelineRow({
  item,
  sessionId,
  agentId,
  onOpenAgent
}: {
  item: TimelineItem
  sessionId: string
  agentId?: string
  onOpenAgent?: (id: string) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const pin = (): void => {
    const title = item.text.split('\n').find((l) => l.trim())?.replace(/^#+\s*/, '').slice(0, 120) ?? 'Decisão'
    call('decisions:pin', sessionId, item.uuid, title, item.text).then(() => setPinned(true))
  }
  const onMenu = (e: MouseEvent): void => {
    e.preventDefault()
    void (async () => {
      const choice = await call('menu:popup', timelineMenu({ kind: item.kind, hasAgent: !!(item.agentId && onOpenAgent) }))
      // The timeline clips long texts; copy the whole one from the transcript.
      if (choice === 'copy') await copyText((await call('sessions:itemText', sessionId, item.uuid, agentId).catch(() => null)) ?? item.text)
      else if (choice === 'pinDecision') pin()
      else if (choice === 'agent' && item.agentId) onOpenAgent?.(item.agentId)
    })()
  }

  if (item.kind === 'user') {
    return (
      <div className="group my-2 flex gap-2 rounded-[6px] bg-raised px-3 py-2" onContextMenu={onMenu}>
        <div className="min-w-0 flex-1 text-[13px] whitespace-pre-wrap selectable">{item.text}</div>
        <span className="num text-2xs text-ink-faint">{clock(item.ts)}</span>
      </div>
    )
  }
  if (item.kind === 'assistant') {
    return (
      <div className="group relative my-1.5 px-1" onContextMenu={onMenu}>
        <div className="markdown text-[13px] leading-relaxed selectable">
          <Markdown components={{ a: ExternalLink }}>{item.text}</Markdown>
        </div>
        <div className="mt-0.5 flex items-center gap-3 text-2xs text-ink-faint">
          {item.usage && (
            <span className="num" title="entrada / saída / cache lido">
              {tokens(item.usage.input + item.usage.cacheRead + item.usage.cacheWrite)} → {tokens(item.usage.output)}
            </span>
          )}
          <button className={clsx('flex items-center gap-1 hover:text-ink', pinned ? 'text-wait' : 'opacity-0 group-hover:opacity-100')} onClick={pin}>
            <Pin size={11} /> {pinned ? 'Fixada' : 'Fixar como decisão'}
          </button>
        </div>
      </div>
    )
  }
  if (item.kind === 'thinking') {
    return <div className="my-1 border-l-2 border-line px-3 text-xs whitespace-pre-wrap text-ink-faint italic selectable" onContextMenu={onMenu}>{item.text}</div>
  }
  if (item.kind === 'system') {
    return <div className="my-2 text-center text-2xs text-ink-faint" onContextMenu={onMenu}>{item.text}</div>
  }
  const isAgent = item.kind === 'tool_use' && (item.toolName === 'Agent' || item.toolName === 'Task')
  return (
    <div className={clsx('my-0.5 rounded-[4px] text-xs', item.isError && 'bg-err/10')} onContextMenu={onMenu}>
      <button className="flex w-full items-center gap-2 px-1 py-0.5 text-left hover:bg-raised/40" onClick={() => setOpen(!open)}>
        <span
          className={clsx(
            'shrink-0 font-mono text-[11px]',
            item.kind === 'tool_result' ? (item.isError ? 'text-err' : 'text-ink-faint') : isAgent ? 'text-tok-input' : 'text-run'
          )}
        >
          {item.kind === 'tool_result' ? `↳ ${item.toolName ?? 'resultado'}` : item.toolName}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-muted">{item.text.split('\n')[0]}</span>
        {isAgent && item.agentId && onOpenAgent && (
          <span
            role="link"
            className="flex shrink-0 items-center gap-1 text-2xs text-tok-input hover:underline"
            onClick={(e) => {
              e.stopPropagation()
              onOpenAgent(item.agentId!)
            }}
          >
            <Bot size={11} /> ver subagent
          </span>
        )}
      </button>
      {open && <pre className="selectable mx-1 mb-1 max-h-72 overflow-auto rounded-[4px] bg-ground p-2 font-mono text-[11px] whitespace-pre-wrap text-ink/80">{item.text}</pre>}
    </div>
  )
}
