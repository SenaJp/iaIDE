import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Bot, SquareTerminal, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { chatBadge, pendingOf } from '@shared/attention'
import { restartPlan, terminalMenu, terminalTabMenu } from '@shared/menus'
import type { PtyInfo } from '@shared/types'
import { Button, Empty, IconButton, stateColor } from '../../components/ui'
import { call, copyText } from '../../lib/api'
import { useStore } from '../../store'
import { savePrefs } from '../settings/PreferencesView'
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

/** Right-click on a tab: open, restart, clear, its conversation, or close it / the others / left / right / all. */
async function tabMenu(terminals: PtyInfo[], index: number): Promise<void> {
  const t = terminals[index]
  const ids = terminals.map((x) => x.ptyId)
  const left = ids.slice(0, index)
  const right = ids.slice(index + 1)
  const sid = t.mode !== 'shell' ? t.sessionId : null
  const summary = sid ? await call('sessions:get', sid).catch(() => null) : null
  const session = sid ? { pinned: summary?.pinnedAt != null, indexed: summary !== null } : null
  const choice = await call('menu:popup', terminalTabMenu({ index, count: ids.length, session }))
  const targets = { this: [ids[index]], others: [...left, ...right], left, right, all: ids }[choice ?? '']
  if (targets) closeTerminals(targets)
  else if (choice === 'newClaude') await openTerminal(t.cwd, 'new')
  else if (choice === 'newShell') await openTerminal(t.cwd, 'shell')
  else if (choice === 'restart') {
    const plan = restartPlan(t)
    closeTerminals([t.ptyId])
    await openTerminal(t.cwd, plan.mode, plan.sessionId)
  } else if (choice === 'clear') getTerm(t.ptyId).term.clear()
  else if (sid && choice === 'copyId') await copyText(sid)
  else if (sid && choice === 'pin') await call('sessions:pin', sid, !session!.pinned)
  else if (sid && choice === 'reveal') await call('sessions:reveal', sid)
  else if (sid && choice === 'details') {
    const s = useStore.getState()
    s.setOpenSession(t.cwd, sid)
    s.setInspectorTab('sessions')
    if (!s.prefs.showInspector) void savePrefs({ ...s.prefs, showInspector: true })
  }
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
  const pending = useStore((s) => (t.sessionId ? pendingOf(s.live[t.sessionId], s.seen[t.sessionId]) : null))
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
      <button className="flex items-center gap-1.5" onClick={onSelect} title={chatBadge(pending)?.label}>
        <span
          className={clsx(
            'size-1.5 rounded-full',
            // Same dot as the chat row: a finished, unseen turn is a solid run dot.
            exited ? 'bg-err' : pending === 'unread' ? 'bg-run' : stateColor(live?.state ?? (t.mode === 'shell' ? null : 'idle')),
            live?.state === 'waiting' && 'pulse-wait'
          )}
        />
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
  if (choice === 'copy') await copyText(term.getSelection())
  else if (choice === 'paste') {
    const text = await call('clipboard:read').catch(() => '')
    if (text) term.paste(text)
  } else if (choice === 'selectAll') term.selectAll()
  else if (choice === 'clear') term.clear()
  else if (choice === 'interrupt') await call('pty:write', t.ptyId, '\x03')
  else if (choice === 'copyPath') await copyText(t.cwd)
  else if (choice === 'finder') await call('shell:open', t.cwd, 'finder')
  else if (choice === 'close') closeTerminals([t.ptyId])
  if (choice && choice !== 'close') focusTerm(t.ptyId)
}
