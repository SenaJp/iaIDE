import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Bot, SquareTerminal, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { terminalMenu } from '@shared/menus'
import type { PtyInfo } from '@shared/types'
import { Button, Empty, IconButton, stateColor } from '../../components/ui'
import { call } from '../../lib/api'
import { useStore } from '../../store'
import { closeTerminals, openTerminal } from './actions'
import { attachTerm, focusTerm, getTerm } from './registry'

export function TerminalArea({ cwd }: { cwd: string }): ReactNode {
  const terminals = useStore(useShallow((s) => s.terminals.filter((t) => t.cwd === cwd)))
  const activeId = useStore((s) => s.activePty[cwd] ?? null)
  const setActive = useStore((s) => s.setActivePty)
  const active = terminals.find((t) => t.ptyId === activeId) ?? terminals[terminals.length - 1] ?? null

  return (
    <div className="flex h-full flex-col bg-term">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line bg-panel px-2">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
          {terminals.map((t, i) => (
            <TerminalTab
              key={t.ptyId}
              t={t}
              active={t.ptyId === active?.ptyId}
              onSelect={() => setActive(cwd, t.ptyId)}
              onContextMenu={() => void tabMenu(terminals, i)}
            />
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
          <TerminalView key={active.ptyId} t={active} />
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

/** Right-click on a tab: close it, the others, everything to its left/right, or all. */
async function tabMenu(terminals: PtyInfo[], index: number): Promise<void> {
  const ids = terminals.map((t) => t.ptyId)
  const left = ids.slice(0, index)
  const right = ids.slice(index + 1)
  const choice = await call('menu:popup', [
    { id: 'this', label: 'Fechar' },
    { id: 'others', label: 'Fechar os outros', enabled: ids.length > 1 },
    { separator: true },
    { id: 'left', label: 'Fechar os da esquerda', enabled: left.length > 0 },
    { id: 'right', label: 'Fechar os da direita', enabled: right.length > 0 },
    { separator: true },
    { id: 'all', label: 'Fechar todos' }
  ])
  const targets = { this: [ids[index]], others: [...left, ...right], left, right, all: ids }[choice ?? '']
  if (targets) closeTerminals(targets)
}

function TerminalTab({
  t,
  active,
  onSelect,
  onContextMenu
}: {
  t: PtyInfo
  active: boolean
  onSelect: () => void
  onContextMenu: () => void
}): ReactNode {
  const live = useStore((s) => (t.sessionId ? s.live[t.sessionId] : undefined))
  const exited = useStore((s) => s.exited[t.ptyId] !== undefined)
  const label = t.mode === 'shell' ? 'shell' : `claude ${t.sessionId?.slice(0, 6) ?? ''}`
  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault()
        onContextMenu()
      }}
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
        onClick={() => closeTerminals([t.ptyId])}
      >
        <X size={12} />
      </IconButton>
    </div>
  )
}

function TerminalView({ t }: { t: PtyInfo }): ReactNode {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => (ref.current ? attachTerm(t.ptyId, ref.current) : undefined), [t.ptyId])
  return (
    <div
      ref={ref}
      className="absolute inset-0"
      onContextMenu={(e) => {
        e.preventDefault()
        void contentMenu(t)
      }}
    />
  )
}

/** Right-click inside a terminal: clipboard, clear, interrupt, its folder, close. */
async function contentMenu(t: PtyInfo): Promise<void> {
  const { term } = getTerm(t.ptyId)
  const exited = useStore.getState().exited[t.ptyId] !== undefined
  const choice = await call('menu:popup', terminalMenu({ hasSelection: term.hasSelection(), exited }))
  if (choice === 'copy') await navigator.clipboard.writeText(term.getSelection())
  else if (choice === 'paste') {
    const text = await navigator.clipboard.readText().catch(() => '')
    if (text) term.paste(text)
  } else if (choice === 'selectAll') term.selectAll()
  else if (choice === 'clear') term.clear()
  else if (choice === 'interrupt') await call('pty:write', t.ptyId, '\x03')
  else if (choice === 'copyPath') await navigator.clipboard.writeText(t.cwd)
  else if (choice === 'finder') await call('shell:open', t.cwd, 'finder')
  else if (choice === 'close') closeTerminals([t.ptyId])
  if (choice && choice !== 'close') focusTerm(t.ptyId)
}
