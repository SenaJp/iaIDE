import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Bot, SquareTerminal, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import type { PtyInfo } from '@shared/types'
import { Button, Empty, IconButton, stateColor } from '../../components/ui'
import { call } from '../../lib/api'
import { useStore } from '../../store'
import { openTerminal } from './actions'
import { attachTerm, disposeTerm } from './registry'

export function TerminalArea({ cwd }: { cwd: string }): ReactNode {
  const terminals = useStore(useShallow((s) => s.terminals.filter((t) => t.cwd === cwd)))
  const activeId = useStore((s) => s.activePty[cwd] ?? null)
  const setActive = useStore((s) => s.setActivePty)
  const active = terminals.find((t) => t.ptyId === activeId) ?? terminals[terminals.length - 1] ?? null

  return (
    <div className="flex h-full flex-col bg-[#11161c]">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line bg-panel px-2">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
          {terminals.map((t) => (
            <TerminalTab key={t.ptyId} t={t} active={t.ptyId === active?.ptyId} onSelect={() => setActive(cwd, t.ptyId)} />
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={() => openTerminal(cwd, 'new')}>
          <Bot size={13} /> Claude
        </Button>
        <Button size="sm" variant="ghost" onClick={() => openTerminal(cwd, 'shell')}>
          <SquareTerminal size={13} /> Shell
        </Button>
      </div>
      <div className="relative min-h-0 flex-1">
        {active ? (
          <TerminalView key={active.ptyId} ptyId={active.ptyId} />
        ) : (
          <Empty
            title="Nenhum terminal aberto nesta demanda"
            action={
              <div className="flex gap-2">
                <Button variant="primary" onClick={() => openTerminal(cwd, 'new')}>
                  <Bot size={14} /> Iniciar Claude
                </Button>
                <Button onClick={() => openTerminal(cwd, 'shell')}>
                  <SquareTerminal size={14} /> Abrir shell
                </Button>
              </div>
            }
          >
            Cada sessão do Claude aberta aqui aparece ao vivo no painel ao lado, com tokens, subagents e decisões.
          </Empty>
        )}
      </div>
    </div>
  )
}

function TerminalTab({ t, active, onSelect }: { t: PtyInfo; active: boolean; onSelect: () => void }): ReactNode {
  const live = useStore((s) => (t.sessionId ? s.live[t.sessionId] : undefined))
  const exited = useStore((s) => s.exited[t.ptyId] !== undefined)
  const remove = useStore((s) => s.removeTerminal)
  const label = t.mode === 'shell' ? 'shell' : `claude ${t.sessionId?.slice(0, 6) ?? ''}`
  return (
    <div
      className={clsx(
        'group flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] pr-0.5 pl-2 text-xs',
        active ? 'bg-raised text-ink' : 'text-ink-muted hover:bg-raised/50'
      )}
    >
      <button className="flex items-center gap-1.5" onClick={onSelect}>
        <span className={clsx('size-1.5 rounded-full', exited ? 'bg-err' : stateColor(live?.state ?? (t.mode === 'shell' ? null : 'idle')), live?.state === 'waiting' && 'pulse-wait')} />
        <span className="font-mono">{label}</span>
      </button>
      <IconButton
        label="Fechar terminal"
        className="size-5 opacity-60 group-hover:opacity-100"
        onClick={() => {
          if (!exited) call('pty:kill', t.ptyId)
          disposeTerm(t.ptyId)
          remove(t.ptyId)
        }}
      >
        <X size={12} />
      </IconButton>
    </div>
  )
}

function TerminalView({ ptyId }: { ptyId: string }): ReactNode {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => (ref.current ? attachTerm(ptyId, ref.current) : undefined), [ptyId])
  return <div ref={ref} className="absolute inset-0" />
}
