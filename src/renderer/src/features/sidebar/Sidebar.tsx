import clsx from 'clsx'
import { ChevronRight, CircleDollarSign, Eye, FolderPlus, GitBranchPlus, LayoutDashboard, PanelLeftClose, Pin, PinOff, Plus, Settings2, Store, Trash2, UserCog } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { pendingSummary } from '@shared/attention'
import { filterHides, runningFilterLabel } from '@shared/chats'
import { toggleRunningOnly } from '@shared/preferences'
import { PROJECT_COLORS, projectMenu, worktreeMenu } from '@shared/menus'
import { quickChatPath, sortProjects } from '@shared/projects'
import type { IndexStatus, Project, Worktree } from '@shared/types'
import { Button, IconButton, STATE_LABEL, stateColor } from '../../components/ui'
import { call, copyText, errorText, useEvent, useQuery } from '../../lib/api'
import { findWorktree, liveForPath, useStore, worktreePaths } from '../../store'
import { ChatList } from './ChatList'
import { MusicWidget } from '../music/MusicWidget'
import { NotificationCenter } from '../notifications/NotificationCenter'
import { PomodoroWidget } from '../pomodoro/PomodoroWidget'
import { savePrefs, toggleSidebar } from '../settings/PreferencesView'
import { closeTerminals, openTerminal } from '../terminal/actions'
import { RemoveDialog } from '../worktree/WorktreeView'
import { NewDemandDialog } from './NewDemandDialog'
import { pinProject, pinTarget } from './projectPin'

const NO_WORKTREES: Worktree[] = []

/** Whether the running-only filter hides the sidebar group of these worktree paths. */
function hiddenByFilter(s: ReturnType<typeof useStore.getState>, paths: string[]): boolean {
  const viewing = s.view.kind === 'worktree' ? s.view.path : null
  return filterHides({ runningOnly: s.prefs.sidebarRunningOnly, live: s.live, seen: s.seen, paths, worktrees: worktreePaths(s.worktrees), viewing })
}

export async function reloadProjects(): Promise<void> {
  const s = useStore.getState()
  const projects = await call('projects:list')
  s.setProjects(projects)
  await Promise.all(
    projects.map((p) =>
      call('worktrees:list', p.id)
        .then((l) => useStore.getState().setWorktrees(p.id, l))
        .catch(() => useStore.getState().setWorktrees(p.id, []))
    )
  )
}

export function Sidebar(): ReactNode {
  const projects = useStore((s) => s.projects)
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const [newFor, setNewFor] = useState<Project | null>(null)
  const [error, setError] = useState<string | null>(null)
  const runningOnly = useStore((s) => s.prefs.sidebarRunningOnly)
  const noneInFlight = useStore((s) => hiddenByFilter(s, worktreePaths(s.worktrees)))
  // With a worktree open, the Marketplace comes with its project as the install target.
  const openMarketplace = (): void => {
    const s = useStore.getState()
    const wt = s.view.kind === 'worktree' ? findWorktree(s.worktrees, s.view.path) : null
    setView(wt ? { kind: 'marketplace', projectId: wt.projectId, worktreePath: wt.path } : { kind: 'marketplace' })
  }

  async function addProject(): Promise<void> {
    setError(null)
    const dir = await call('dialog:pickFolder')
    if (!dir) return
    try {
      const p = await call('projects:add', dir)
      await reloadProjects()
      useStore.getState().toggleProject(p.id, true)
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <aside className="flex h-full flex-col border-r border-line bg-panel">
      <div className="drag flex h-[42px] shrink-0 items-center justify-end gap-1.5 pr-2 pl-20">
        <span className="font-cond text-[13px] font-semibold tracking-wide text-ink-muted">IAide</span>
        <NotificationCenter />
        <IconButton label="Esconder barra lateral" className="no-drag" onClick={() => void toggleSidebar()}>
          <PanelLeftClose size={14} />
        </IconButton>
      </div>

      <nav className="px-2 pb-2">
        <NavItem active={view.kind === 'overview'} onClick={() => setView({ kind: 'overview' })} icon={<LayoutDashboard size={14} />}>
          Visão geral
        </NavItem>
        <NavItem active={view.kind === 'marketplace'} onClick={openMarketplace} icon={<Store size={14} />}>
          Marketplace
        </NavItem>
      </nav>

      <div className="flex items-center justify-between px-3 pt-2 pb-1">
        <span className="text-2xs font-medium text-ink-faint">Projetos</span>
        <div className="flex items-center gap-0.5">
          <IconButton label={runningFilterLabel(runningOnly)} aria-pressed={runningOnly} className={clsx(runningOnly && 'bg-raised')} onClick={() => void savePrefs(toggleRunningOnly(useStore.getState().prefs))}>
            <Eye size={14} className={clsx(runningOnly && 'text-run')} />
          </IconButton>
          <IconButton label="Adicionar projeto" onClick={addProject}>
            <FolderPlus size={14} />
          </IconButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {error && <p className="mx-1 mb-2 text-2xs text-err selectable">{error}</p>}
        {projects.length === 0 && (
          <div className="mx-1 mt-2 rounded-[6px] border border-dashed border-line p-3 text-xs text-ink-muted">
            Adicione um repositório git para criar demandas em worktrees separadas.
            <Button className="mt-3" size="sm" onClick={addProject}>
              <FolderPlus size={13} /> Adicionar projeto
            </Button>
          </div>
        )}
        {projects.length > 0 && noneInFlight && <p className="mx-1 mt-1 text-2xs text-ink-faint">Nenhum chat em execução</p>}
        {sortProjects(projects).map((p) => (
          <ProjectGroup key={p.id} project={p} onNewDemand={() => setNewFor(p)} />
        ))}
      </div>

      <div className="border-t border-line px-2 py-2">
        <PomodoroWidget />
        <MusicWidget />
        <NavItem active={view.kind === 'preferences'} onClick={() => setView({ kind: 'preferences' })} icon={<UserCog size={14} />}>
          Preferências
        </NavItem>
        <NavItem active={view.kind === 'config'} onClick={() => setView({ kind: 'config' })} icon={<Settings2 size={14} />}>
          Configuração do Claude
        </NavItem>
        <NavItem active={view.kind === 'settings'} onClick={() => setView({ kind: 'settings' })} icon={<CircleDollarSign size={14} />}>
          Preços dos modelos
        </NavItem>
        <IndexIndicator />
      </div>

      {newFor && <NewDemandDialog project={newFor} onClose={() => setNewFor(null)} />}
    </aside>
  )
}

function NavItem({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }): ReactNode {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-[12.5px]',
        active ? 'bg-raised text-ink' : 'text-ink-muted hover:bg-raised/60 hover:text-ink'
      )}
    >
      {icon}
      {children}
    </button>
  )
}

function ProjectGroup({ project, onNewDemand }: { project: Project; onNewDemand: () => void }): ReactNode {
  const open = useStore((s) => s.expanded[project.id] ?? true)
  const toggle = useStore((s) => s.toggleProject)
  const list = useStore((s) => s.worktrees[project.id] ?? NO_WORKTREES)
  const pending = useStore(useShallow((s) => pendingSummary(s.live, s.seen, list.map((w) => w.path))))
  const pendingTotal = pending.waiting + pending.unread
  const hidden = useStore((s) => hiddenByFilter(s, list.map((w) => w.path)))
  const [confirm, setConfirm] = useState(false)
  const pinned = project.pinnedAt !== null

  // No dialog, branch or worktree: Claude in the repository as it is; the chat takes its title from the first message.
  function newChat(): void {
    openTerminal(quickChatPath(project, useStore.getState().worktrees[project.id]), 'new').catch((e) => console.error('[projects] novo chat', e))
  }

  async function menu(): Promise<void> {
    const choice = await call('menu:popup', projectMenu({ expanded: open, color: project.color, pinned }))
    if (!choice) return
    if (choice === 'newChat') newChat()
    else if (choice === 'newDemand') onNewDemand()
    else if (choice.startsWith('open:')) await call('shell:open', project.repoPath, choice.slice(5) as 'finder' | 'vscode' | 'cursor')
    else if (choice === 'copyPath') await copyText(project.repoPath)
    else if (choice.startsWith('color:')) setProjectColor(project, choice === 'color:none' ? null : choice.slice(6))
    else if (choice === 'pin') setProjectPinned(project, pinTarget(project))
    else if (choice === 'toggle') toggle(project.id, !open)
    else if (choice === 'remove') {
      const ok = await call('dialog:confirm', `Remover “${project.name}” do IAide?`, 'O repositório, as worktrees e as conversas continuam no disco; o projeto só sai da lista.', 'Remover')
      if (ok) await call('projects:remove', project.id).then(reloadProjects)
    }
  }

  if (hidden) return null
  return (
    <div className="mb-1.5">
      <div
        className="group flex h-7 items-center gap-1 rounded-[5px] pr-1 hover:bg-raised/50"
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
      >
        <button className="flex h-full shrink-0 items-center pl-1" aria-label={open ? 'Recolher' : 'Expandir'} onClick={() => toggle(project.id, !open)}>
          <ChevronRight size={13} className={clsx('text-ink-faint transition-transform', open && 'rotate-90')} />
        </button>
        <ProjectColor project={project} />
        <button className="flex min-w-0 flex-1 items-center gap-1 text-left" onClick={() => toggle(project.id, !open)}>
          <span className="truncate text-[13px] font-medium">{project.name}</span>
          {pinned && <Pin size={10} className="shrink-0 text-ink-faint" aria-label="Fixado" />}
          <span className="num ml-1 text-2xs text-ink-faint">{list.length}</span>
          {pendingTotal > 0 && (
            <span
              className={clsx(
                'num ml-1 shrink-0 rounded-full px-1.5 text-[10px] leading-4 font-semibold',
                pending.waiting ? 'bg-wait/20 text-wait' : 'bg-run/15 text-run'
              )}
              title={[pending.waiting && `${pending.waiting} aguardando você`, pending.unread && `${pending.unread} com nova resposta`].filter(Boolean).join(', ')}
            >
              {pendingTotal}
            </span>
          )}
        </button>
        <IconButton label={pinned ? 'Desafixar' : 'Fixar no topo'} className="opacity-0 group-hover:opacity-100" onClick={() => setProjectPinned(project, pinTarget(project))}>
          {pinned ? <PinOff size={12} /> : <Pin size={12} />}
        </IconButton>
        <IconButton
          label="Remover projeto do IAide"
          className="opacity-0 group-hover:opacity-100"
          onClick={() => (confirm ? call('projects:remove', project.id).then(reloadProjects) : setConfirm(true))}
          onMouseLeave={() => setConfirm(false)}
        >
          <Trash2 size={12} className={confirm ? 'text-err' : ''} />
        </IconButton>
        <IconButton label="Nova demanda" onClick={onNewDemand}>
          <GitBranchPlus size={13} />
        </IconButton>
        <IconButton label="Novo chat" onClick={newChat}>
          <Plus size={14} />
        </IconButton>
      </div>
      {open && (
        <div className="mt-0.5 space-y-px pl-2">
          {list.map((w) => (
            <Strip key={w.path} wt={w} />
          ))}
        </div>
      )}
    </div>
  )
}

// Optimistic: a single UPDATE in main, no project/worktree reload (the custom picker fires on every drag).
function setProjectColor(project: Project, color: string | null): void {
  const s = useStore.getState()
  s.setProjects(s.projects.map((p) => (p.id === project.id ? { ...p, color } : p)))
  call('projects:setColor', project.id, color).catch((e) => {
    // Not saved (e.g. a stale main process): show the persisted state instead of a color that would vanish.
    console.error('[projects] cor não salva', e)
    void reloadProjects()
  })
}

function setProjectPinned(project: Project, pinned: boolean): void {
  void pinProject(project.id, pinned, {
    getProjects: () => useStore.getState().projects,
    setProjects: (l) => useStore.getState().setProjects(l),
    save: (id, p) => call('projects:setPinned', id, p),
    reload: reloadProjects,
    now: Date.now
  })
}

/** Color swatch before the project name; click to pick a preset, a custom color or none. */
function ProjectColor({ project }: { project: Project }): ReactNode {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])
  const pick = (color: string | null): void => setProjectColor(project, color)

  return (
    <div ref={ref} className="relative flex shrink-0 items-center">
      <button
        aria-label="Cor do projeto"
        title="Cor do projeto"
        onClick={() => setOpen(!open)}
        className="flex size-5 items-center justify-center rounded-[4px] hover:bg-raised"
      >
        {project.color ? (
          <span className="size-2.5 rounded-[3px]" style={{ background: project.color }} />
        ) : (
          <span className={clsx('size-2.5 rounded-[3px] border border-dashed border-ink-faint', !open && 'opacity-0 group-hover:opacity-100')} />
        )}
      </button>
      {open && (
        <div className="absolute top-6 left-0 z-40 w-[172px] rounded-[6px] border border-line bg-panel p-2 shadow-lg shadow-black/30">
          <div className="grid grid-cols-4 gap-1.5">
            {PROJECT_COLORS.map(({ hex: c }) => (
              <button
                key={c}
                aria-label={`Usar ${c}`}
                onClick={() => {
                  pick(c)
                  setOpen(false)
                }}
                className={clsx('h-6 rounded-[4px] transition-transform hover:scale-110', project.color === c && 'ring-2 ring-ink ring-offset-2 ring-offset-panel')}
                style={{ background: c }}
              />
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line-soft pt-2 text-2xs">
            <label className="flex cursor-pointer items-center gap-1.5 text-ink-muted hover:text-ink">
              <input
                type="color"
                className="size-4 cursor-pointer rounded-[3px] border-0 bg-transparent p-0"
                value={project.color ?? '#8593a3'}
                onChange={(e) => pick(e.target.value)}
              />
              Personalizada
            </label>
            {project.color && (
              <button
                className="text-ink-faint hover:text-ink"
                onClick={() => {
                  pick(null)
                  setOpen(false)
                }}
              >
                Sem cor
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** A worktree "flight strip": colored state bar, demand title, branch, live activity. */
function Strip({ wt }: { wt: Worktree }): ReactNode {
  const active = useStore((s) => s.view.kind === 'worktree' && s.view.path === wt.path)
  const live = useStore((s) => liveForPath(s.live, wt.path))
  const termCount = useStore((s) => s.terminals.filter((t) => t.cwd === wt.path).length)
  const setView = useStore((s) => s.setView)
  const state = live?.state ?? null
  const hidden = useStore((s) => hiddenByFilter(s, [wt.path]))
  const [removing, setRemoving] = useState<number | null>(null)

  async function deleteChats(): Promise<void> {
    const ids = await call('sessions:deleteAll', wt.path)
    if (!ids.length) return
    const s = useStore.getState()
    closeTerminals(s.terminals.filter((t) => t.sessionId && ids.includes(t.sessionId)).map((t) => t.ptyId))
    if (ids.includes(s.openSession[wt.path] ?? '')) s.setOpenSession(wt.path, null)
  }

  /** Open the header's "Remover worktree" dialog, with the uncommitted-changes count it guards on. */
  async function startRemove(): Promise<void> {
    setRemoving((await call('worktrees:status', wt.path).catch(() => null))?.dirty ?? 0)
  }

  async function menu(): Promise<void> {
    const choice = await call('menu:popup', worktreeMenu({ isMain: wt.isMain, hasBranch: wt.branch !== null, terminals: termCount }))
    if (!choice) return
    if (choice === 'newClaude') await openTerminal(wt.path, 'new')
    else if (choice === 'newShell') await openTerminal(wt.path, 'shell')
    else if (choice.startsWith('open:')) await call('shell:open', wt.path, choice.slice(5) as 'finder' | 'vscode' | 'cursor')
    else if (choice === 'copyBranch' && wt.branch) await copyText(wt.branch)
    else if (choice === 'copyPath') await copyText(wt.path)
    else if (choice === 'closeTerminals') closeTerminals(useStore.getState().terminals.filter((t) => t.cwd === wt.path).map((t) => t.ptyId))
    else if (choice === 'deleteChats') await deleteChats()
    else if (choice === 'removeWorktree') await startRemove()
  }

  if (hidden && removing === null) return null
  return (
    <div
      className="group/strip relative"
      onContextMenu={(e) => {
        // Chats inside the strip have their own menu.
        if (e.defaultPrevented) return
        e.preventDefault()
        void menu()
      }}
    >
      <button
        onClick={() => setView({ kind: 'worktree', path: wt.path })}
        className={clsx(
          'relative flex w-full items-stretch gap-2 rounded-[4px] py-1.5 pr-2 pl-0 text-left',
          // A chat waiting inside tints the whole row, not only the strip.
          state === 'waiting' ? (active ? 'bg-wait/20' : 'bg-wait/10 hover:bg-wait/15') : active ? 'bg-raised' : 'hover:bg-raised/50'
        )}
      >
        <span className={clsx('w-[3px] shrink-0 rounded-full', stateColor(state), state === 'waiting' && 'pulse-wait')} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={clsx('truncate font-cond text-[13px] font-medium', active ? 'text-ink' : 'text-ink/90')}>{wt.title}</span>
            {wt.isMain && <span className="shrink-0 rounded-[3px] bg-line-soft px-1 text-[10px] text-ink-faint">principal</span>}
            {wt.ephemeral && (
              <span className="shrink-0 rounded-[3px] bg-line-soft px-1 text-[10px] text-ink-faint" title="Pasta apagada ao finalizar (tudo commitado e terminais fechados)">
                temporária
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-2xs">
            <span className="truncate font-mono text-ink-faint">{wt.branch ?? `detached ${wt.head}`}</span>
            {state && state !== 'idle' && (
              <span className={clsx('shrink-0', state === 'waiting' ? 'text-wait' : 'text-run')}>
                {state === 'running' && live?.lastTool ? live.lastTool : STATE_LABEL[state]}
              </span>
            )}
          </span>
        </span>
        {termCount > 0 && <span className={clsx('num self-center text-2xs text-ink-faint', !wt.isMain && 'group-hover/strip:invisible')}>{termCount}</span>}
      </button>
      {!wt.isMain && (
        <IconButton
          label="Remover worktree"
          className="absolute top-1.5 right-1 opacity-0 group-hover/strip:opacity-100 hover:text-err focus-visible:opacity-100"
          onClick={() => void startRemove()}
        >
          <Trash2 size={12} />
        </IconButton>
      )}
      <ChatList path={wt.path} active={active} />
      {removing !== null && <RemoveDialog wt={wt} dirty={removing} onClose={() => setRemoving(null)} />}
    </div>
  )
}

function IndexIndicator(): ReactNode {
  const { data, reload } = useQuery(() => call('index:status'), [])
  const [status, setStatus] = useState<IndexStatus | null>(null)
  useEvent('index:status', setStatus)
  const s = status ?? data
  if (!s) return null
  return (
    <button
      className="mt-1 flex w-full items-center gap-2 px-2 py-1 text-left text-2xs text-ink-faint hover:text-ink-muted"
      title="Reindexar todos os transcripts"
      onClick={() => {
        call('index:rebuild').then(reload)
      }}
    >
      <span className={clsx('size-1.5 rounded-full', s.indexing ? 'bg-run pulse-wait' : 'bg-ok/70')} />
      {s.indexing ? (
        <span className="num">
          Indexando {s.filesIndexed}/{s.filesTotal}
        </span>
      ) : (
        <span className="num">{s.filesTotal} transcripts indexados</span>
      )}
    </button>
  )
}
