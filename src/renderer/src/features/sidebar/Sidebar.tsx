import clsx from 'clsx'
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, CircleDollarSign, Eye, FolderPlus, GitBranchPlus, LayoutDashboard, PanelLeftClose, Pin, PinOff, Plus, Settings2, Smartphone, Store, Trash2, UserCog } from 'lucide-react'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { pendingSummary } from '@shared/attention'
import { filterHides, runningFilterLabel } from '@shared/chats'
import { toggleRunningOnly } from '@shared/preferences'
import { newChatMenu, projectMenu, worktreeMenu } from '@shared/menus'
import { checkoutConfirm, principalRows } from '@shared/principalBranch'
import { plateColors } from '@shared/projectBadge'
import { quickChatPath, sortProjects } from '@shared/projects'
import { COLLAPSE_ALL, allToggled, chatsOpen, collapseAllLabel, projectOpen, sectionOpen, withProjectOpen, worktreeClick, worktreeHint } from '@shared/sidebarCollapse'
import { collapseAllShortcut } from '@shared/shortcuts'
import { themeById } from '@shared/themes'
import type { IndexStatus, Project, Worktree } from '@shared/types'
import { backgroundOnly, liveLabel } from '@shared/waitReason'
import { Button, IconButton, stateColor } from '../../components/ui'
import { call, copyText, errorText, useEvent, useQuery } from '../../lib/api'
import { findWorktree, liveForPath, useStore, worktreePaths } from '../../store'
import { ChatList } from './ChatList'
import { SectionTitle, TaskSection } from '../tasks/TaskSection'
import { MusicWidget } from '../music/MusicWidget'
import { NotificationCenter } from '../notifications/NotificationCenter'
import { PomodoroWidget } from '../pomodoro/PomodoroWidget'
import { DevicesModal } from '../remote/DevicesModal'
import { savePrefs, toggleSidebar } from '../settings/PreferencesView'
import { closeTerminals, openTerminal } from '../terminal/actions'
import { RemoveDialog } from '../worktree/WorktreeView'
import { NewDemandDialog } from './NewDemandDialog'
import { PrincipalBranchDialog } from './PrincipalBranchDialog'
import { ProjectAppearance, setProjectColor } from './ProjectAppearance'
import { pinProject, pinTarget } from './projectPin'

const NO_WORKTREES: Worktree[] = []

/** Whether the running-only filter hides the sidebar group of these worktree paths. */
function hiddenByFilter(s: ReturnType<typeof useStore.getState>, paths: string[]): boolean {
  const viewing = s.view.kind === 'worktree' ? s.view.path : null
  return filterHides({ runningOnly: s.prefs.sidebarRunningOnly, live: s.live, seen: s.seen, paths, worktrees: worktreePaths(s.worktrees), viewing })
}

/** The button next to the eye and ⌘⇧E: collapse or expand every project and chat list, also those the eye filter hides. */
export function toggleAllCollapsed(): Promise<void> {
  return savePrefs(allToggled(useStore.getState()))
}

function setProjectOpen(id: string, open: boolean): void {
  void savePrefs(withProjectOpen(useStore.getState().prefs, id, open))
}

export async function reloadProjects(): Promise<void> {
  const s = useStore.getState()
  const projects = await call('projects:list')
  s.setProjects(projects)
  await Promise.all(
    projects.flatMap((p) => [
      call('worktrees:list', p.id)
        .then((l) => useStore.getState().setWorktrees(p.id, l))
        .catch(() => useStore.getState().setWorktrees(p.id, [])),
      call('worktrees:principal', p.id)
        .then((info) => useStore.getState().setPrincipal(p.id, info))
        .catch((e) => console.error('[projects] branch principal', e))
    ])
  )
}

export function Sidebar(): ReactNode {
  const projects = useStore((s) => s.projects)
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const [newFor, setNewFor] = useState<Project | null>(null)
  const [principalFor, setPrincipalFor] = useState<Project | null>(null)
  const [devicesOpen, setDevicesOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const runningOnly = useStore((s) => s.prefs.sidebarRunningOnly)
  const noneInFlight = useStore((s) => hiddenByFilter(s, worktreePaths(s.worktrees)))
  const collapseLabel = useStore((s) => collapseAllLabel(s.prefs, s.projects.map((p) => p.id)))
  const projectsOpen = useStore((s) => sectionOpen(s.prefs, 'projects'))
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
      setProjectOpen(p.id, true)
    } catch (e) {
      setError(errorText(e))
    }
  }

  // Any project, also one the running-only filter hides; the chat runs on its principal branch.
  async function newChatInProject(): Promise<void> {
    const choice = await call('menu:popup', newChatMenu(useStore.getState().projects))
    if (!choice?.startsWith('project:')) return
    const projectId = choice.slice('project:'.length)
    setError(null)
    try {
      const dir = await call('worktrees:mainBranch', projectId)
      useStore.getState().setWorktrees(projectId, await call('worktrees:list', projectId))
      await openTerminal(dir, 'new')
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

      <TaskSection />

      <div className="flex items-center justify-between px-3 pt-2 pb-1">
        <SectionTitle section="projects">Projetos</SectionTitle>
        <div className="flex items-center gap-0.5">
          <IconButton label={runningFilterLabel(runningOnly)} aria-pressed={runningOnly} className={clsx(runningOnly && 'bg-raised')} onClick={() => void savePrefs(toggleRunningOnly(useStore.getState().prefs))}>
            <Eye size={14} className={clsx(runningOnly && 'text-run')} />
          </IconButton>
          {collapseLabel && (
            <IconButton label={`${collapseLabel} (${collapseAllShortcut(window.iaide.platform)})`} onClick={() => void toggleAllCollapsed()}>
              {collapseLabel === COLLAPSE_ALL ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
            </IconButton>
          )}
          <IconButton label="Novo chat em um projeto" onClick={() => void newChatInProject()}>
            <Plus size={14} />
          </IconButton>
          <IconButton label="Adicionar projeto" onClick={addProject}>
            <FolderPlus size={14} />
          </IconButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {error && <p className="mx-1 mb-2 text-2xs text-err selectable">{error}</p>}
        {projectsOpen && (
          <>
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
              <ProjectGroup key={p.id} project={p} onNewDemand={() => setNewFor(p)} onPrincipal={() => setPrincipalFor(p)} />
            ))}
          </>
        )}
      </div>

      <div className="border-t border-line px-2 py-2">
        <PomodoroWidget />
        <MusicWidget />
        <NavItem active={devicesOpen} onClick={() => setDevicesOpen(true)} icon={<Smartphone size={14} />}>
          Aparelhos
        </NavItem>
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
      {principalFor && <PrincipalBranchDialog project={principalFor} onClose={() => setPrincipalFor(null)} />}
      {devicesOpen && <DevicesModal onClose={() => setDevicesOpen(false)} />}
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

/** Buttons sitting on a project plate: the plate's muted text color, a translucent hover instead of the panel surface. */
const PLATE_BUTTON = 'text-[var(--plate-muted)]! hover:bg-black/15! hover:text-[inherit]!'

function ProjectGroup({ project, onNewDemand, onPrincipal }: { project: Project; onNewDemand: () => void; onPrincipal: () => void }): ReactNode {
  const open = useStore((s) => projectOpen(s.prefs, project.id))
  const list = useStore((s) => s.worktrees[project.id] ?? NO_WORKTREES)
  const principal = useStore((s) => s.principals[project.id] ?? null)
  const pending = useStore(useShallow((s) => pendingSummary(s.live, s.seen, list.map((w) => w.path))))
  const pendingTotal = pending.waiting + pending.unread
  const hidden = useStore((s) => hiddenByFilter(s, list.map((w) => w.path)))
  const [confirm, setConfirm] = useState(false)
  const pinned = project.pinnedAt !== null
  const theme = themeById(useStore((s) => s.prefs.theme))
  const plate = plateColors(project.color, theme.ui, theme.kind)
  const pendingChip = pending.waiting ? plate.pendingWait : plate.pendingRun

  // No dialog, branch or worktree: Claude in the repository as it is; the chat takes its title from the first message.
  function newChat(): void {
    openTerminal(quickChatPath(project, useStore.getState().worktrees[project.id]), 'new').catch((e) => console.error('[projects] novo chat', e))
  }

  async function menu(): Promise<void> {
    const choice = await call('menu:popup', projectMenu({ expanded: open, color: project.color, pinned }))
    if (!choice) return
    if (choice === 'newChat') newChat()
    else if (choice === 'newDemand') onNewDemand()
    else if (choice === 'principal') onPrincipal()
    else if (choice.startsWith('open:')) await call('shell:open', project.repoPath, choice.slice(5) as 'finder' | 'vscode' | 'cursor')
    else if (choice === 'copyPath') await copyText(project.repoPath)
    else if (choice.startsWith('color:')) setProjectColor(project, choice === 'color:none' ? null : choice.slice(6), reloadProjects)
    else if (choice === 'pin') setProjectPinned(project, pinTarget(project))
    else if (choice === 'toggle') setProjectOpen(project.id, !open)
    else if (choice === 'remove') {
      const ok = await call('dialog:confirm', `Remover “${project.name}” do IAide?`, 'O repositório, as worktrees e as conversas continuam no disco; o projeto só sai da lista.', 'Remover')
      if (ok) await call('projects:remove', project.id).then(reloadProjects)
    }
  }

  if (hidden) return null
  return (
    <div className="mb-1.5">
      <div
        // A raised plate in the project's color (neutral without one); colors and contrast come from plateColors.
        // Hover lightens through a background layer: a `filter` would make the row the containing block of the
        // fixed "Aparência" popover.
        className="group relative flex h-[30px] items-center gap-1 rounded-[7px] border pr-1 [--plate-hover:0] hover:[--plate-hover:0.06]"
        style={
          {
            background: `linear-gradient(rgba(255, 255, 255, var(--plate-hover)), rgba(255, 255, 255, var(--plate-hover))), linear-gradient(180deg, ${plate.top}, ${plate.bottom})`,
            borderColor: plate.edge,
            boxShadow: `inset 0 1px 0 ${plate.highlight}, 0 1px 0 ${plate.shadow}, 0 4px 10px -6px ${plate.shadow}`,
            color: plate.text,
            '--plate-muted': plate.textMuted
          } as CSSProperties
        }
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
      >
        <button className="flex h-full shrink-0 items-center pl-1.5" aria-label={open ? 'Recolher' : 'Expandir'} onClick={() => setProjectOpen(project.id, !open)}>
          <ChevronRight size={13} className={clsx('text-[var(--plate-muted)] transition-transform', open && 'rotate-90')} />
        </button>
        <ProjectAppearance project={project} reload={reloadProjects} />
        <button className="flex min-w-0 flex-1 items-center gap-1 text-left" onClick={() => setProjectOpen(project.id, !open)}>
          <span className="truncate text-[13px] font-semibold tracking-[0.01em]">{project.name}</span>
          {pinned && <Pin size={10} className="shrink-0 text-[var(--plate-muted)]" aria-label="Fixado" />}
          <span className="num ml-1 text-2xs text-[var(--plate-muted)]">{list.length}</span>
          {pendingTotal > 0 && (
            <span
              // Plate colors, not the theme's: a wash of the state color over this plate, with ink checked against it.
              className="num ml-1 shrink-0 rounded-full px-1.5 text-[10px] leading-4 font-semibold"
              style={{ background: pendingChip.bg, color: pendingChip.fg }}
              title={[pending.waiting && `${pending.waiting} aguardando você`, pending.unread && `${pending.unread} com nova resposta`].filter(Boolean).join(', ')}
            >
              {pendingTotal}
            </span>
          )}
        </button>
        <IconButton label={pinned ? 'Desafixar' : 'Fixar no topo'} className={clsx(PLATE_BUTTON, 'opacity-0 group-hover:opacity-100')} onClick={() => setProjectPinned(project, pinTarget(project))}>
          {pinned ? <PinOff size={12} /> : <Pin size={12} />}
        </IconButton>
        <IconButton
          label="Remover projeto do IAide"
          className={clsx(PLATE_BUTTON, 'opacity-0 group-hover:opacity-100')}
          onClick={() => (confirm ? call('projects:remove', project.id).then(reloadProjects) : setConfirm(true))}
          onMouseLeave={() => setConfirm(false)}
        >
          <Trash2 size={12} className={confirm ? 'text-err' : ''} />
        </IconButton>
        <IconButton label="Nova demanda" className={PLATE_BUTTON} onClick={onNewDemand}>
          <GitBranchPlus size={13} />
        </IconButton>
        <IconButton label="Novo chat" className={PLATE_BUTTON} onClick={newChat}>
          <Plus size={14} />
        </IconButton>
      </div>
      {open && (
        <div className="mt-0.5 space-y-px pl-2">
          {principalRows(list, principal).map((r) =>
            r.kind === 'worktree' ? (
              <Strip key={r.wt.path} wt={r.wt} principal={r.principal} />
            ) : (
              <MissingPrincipalStrip key={`principal:${r.branch}`} project={project} branch={r.branch} exists={r.exists} />
            )
          )}
        </div>
      )}
    </div>
  )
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

/** The principal branch when no folder has it checked out: offers to check it out in the root folder. */
function MissingPrincipalStrip({ project, branch, exists }: { project: Project; branch: string; exists: boolean }): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function checkout(): Promise<void> {
    const s = useStore.getState()
    const root = (s.worktrees[project.id] ?? []).find((w) => w.isMain)
    if (!root) return
    const c = checkoutConfirm(root.branch, branch, s.terminals.filter((t) => t.cwd === root.path).length)
    if (!(await call('dialog:confirm', c.message, c.detail, 'Trocar'))) return
    setBusy(true)
    setError(null)
    try {
      await call('worktrees:checkoutPrincipal', project.id)
      await reloadProjects()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex w-full items-stretch gap-2 rounded-[4px] py-1.5 pr-2 pl-0 opacity-60">
      <span className="w-[3px] shrink-0 rounded-full bg-line" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-cond text-[13px] font-medium text-ink/90">{branch}</span>
          <span className="shrink-0 rounded-[3px] bg-line-soft px-1 text-[10px] text-ink-faint">principal</span>
        </span>
        <span className="flex items-center gap-1.5 text-2xs text-ink-faint">{exists ? 'Sem pasta aberta' : 'Branch não encontrada'}</span>
        {exists && (
          <Button size="sm" className="mt-1" disabled={busy} onClick={() => void checkout()}>
            {busy ? 'Trocando…' : 'Fazer checkout na pasta raiz'}
          </Button>
        )}
        {error && <span className="mt-1 block text-2xs break-words text-err">{error}</span>}
      </span>
    </div>
  )
}

/** A worktree "flight strip": colored state bar, demand title, branch, live activity. */
function Strip({ wt, principal }: { wt: Worktree; principal: boolean }): ReactNode {
  const active = useStore((s) => s.view.kind === 'worktree' && s.view.path === wt.path)
  const live = useStore((s) => liveForPath(s.live, wt.path))
  const termCount = useStore((s) => s.terminals.filter((t) => t.cwd === wt.path).length)
  const setView = useStore((s) => s.setView)
  const state = live?.state ?? null
  const hidden = useStore((s) => hiddenByFilter(s, [wt.path]))
  const showChats = useStore((s) => chatsOpen(s.prefs, wt.path))
  const hint = useStore((s) => worktreeHint(s.prefs, wt.path, active))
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

  // A click on the open worktree flips its chat cards; on another one it opens it with its cards shown.
  function select(): void {
    const next = worktreeClick(useStore.getState(), wt.path)
    if (next) void savePrefs(next)
    setView({ kind: 'worktree', path: wt.path })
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
        onClick={select}
        title={hint}
        className={clsx(
          'relative flex w-full items-stretch gap-2 rounded-[4px] py-1.5 pr-2 pl-0 text-left',
          // A chat waiting inside tints the whole row, not only the strip.
          state === 'waiting' ? (active ? 'bg-wait/20' : 'bg-wait/10 hover:bg-wait/15') : active ? 'bg-raised' : 'hover:bg-raised/50'
        )}
      >
        <span className={clsx('w-[3px] shrink-0 rounded-full', stateColor(backgroundOnly(live ?? undefined) ? 'running' : state), state === 'waiting' && 'pulse-wait')} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={clsx('truncate font-cond text-[13px] font-medium', active ? 'text-ink' : 'text-ink/90')}>{wt.title}</span>
            {principal && <span className="shrink-0 rounded-[3px] bg-line-soft px-1 text-[10px] text-ink-faint">principal</span>}
            {wt.ephemeral && (
              <span className="shrink-0 rounded-[3px] bg-line-soft px-1 text-[10px] text-ink-faint" title="Pasta apagada ao finalizar (tudo commitado e terminais fechados)">
                temporária
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-2xs">
            <span className="truncate font-mono text-ink-faint">{wt.branch ?? `detached ${wt.head}`}</span>
            {state && (state !== 'idle' || backgroundOnly(live ?? undefined)) && (
              <span className={clsx('shrink-0', state === 'waiting' ? 'text-wait' : 'text-run')}>
                {liveLabel(live ?? undefined)?.text}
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
      {showChats && <ChatList path={wt.path} active={active} />}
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
