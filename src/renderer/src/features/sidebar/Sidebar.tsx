import clsx from 'clsx'
import { CircleDollarSign, Eye, FolderPlus, LayoutDashboard, PanelLeftClose, Pin, PinOff, Plus, Settings2, Smartphone, Store, UserCog } from 'lucide-react'
import { type CSSProperties, type ReactNode, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { runningFilterLabel } from '@shared/chats'
import { toggleRunningOnly } from '@shared/preferences'
import { newChatMenu } from '@shared/menus'
import { plateColors } from '@shared/projectBadge'
import { activeProjectId, projectHidden, projectSignals } from '@shared/projectView'
import { sortProjects } from '@shared/projects'
import { sectionOpen } from '@shared/sidebarCollapse'
import { themeById } from '@shared/themes'
import type { IndexStatus, Project, Worktree } from '@shared/types'
import { Button, IconButton } from '../../components/ui'
import { call, errorText, useEvent, useQuery } from '../../lib/api'
import { findWorktree, useStore, worktreePaths } from '../../store'
import { SectionTitle, TaskSection } from '../tasks/TaskSection'
import { MusicWidget } from '../music/MusicWidget'
import { NotificationCenter } from '../notifications/NotificationCenter'
import { PomodoroWidget } from '../pomodoro/PomodoroWidget'
import { newProjectChat, openProjectMenu, setProjectPinned } from '../project/projectActions'
import { DevicesModal } from '../remote/DevicesModal'
import { savePrefs, toggleSidebar } from '../settings/PreferencesView'
import { openTerminal } from '../terminal/actions'
import { NewDemandDialog } from './NewDemandDialog'
import { PrincipalBranchDialog } from './PrincipalBranchDialog'
import { ProjectAppearance } from './ProjectAppearance'
import { pinTarget } from './projectPin'

const NO_WORKTREES: Worktree[] = []

/** Whether the running-only filter hides a project's plate (never the active one). */
function hiddenProject(s: ReturnType<typeof useStore.getState>, id: string): boolean {
  return projectHidden({
    runningOnly: s.prefs.sidebarRunningOnly,
    live: s.live,
    seen: s.seen,
    paths: (s.worktrees[id] ?? NO_WORKTREES).map((w) => w.path),
    worktrees: worktreePaths(s.worktrees),
    active: activeProjectId(s.view, s.worktrees) === id
  })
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
  const noneInFlight = useStore((s) => s.projects.every((p) => hiddenProject(s, p.id)))
  const projectsOpen = useStore((s) => sectionOpen(s.prefs, 'projects'))
  // With a worktree or a project open, the Marketplace comes with its project as the install target.
  const openMarketplace = (): void => {
    const s = useStore.getState()
    const wt = s.view.kind === 'worktree' ? findWorktree(s.worktrees, s.view.path) : null
    if (wt) setView({ kind: 'marketplace', projectId: wt.projectId, worktreePath: wt.path })
    else setView(s.view.kind === 'project' ? { kind: 'marketplace', projectId: s.view.id } : { kind: 'marketplace' })
  }

  async function addProject(): Promise<void> {
    setError(null)
    const dir = await call('dialog:pickFolder')
    if (!dir) return
    try {
      const p = await call('projects:add', dir)
      await reloadProjects()
      setView({ kind: 'project', id: p.id })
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
              <ProjectRow key={p.id} project={p} onNewDemand={() => setNewFor(p)} onPrincipal={() => setPrincipalFor(p)} />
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

/** A project plate: a click opens the project view; the chips say who waits and how many chats Claude is working on. */
function ProjectRow({ project, onNewDemand, onPrincipal }: { project: Project; onNewDemand: () => void; onPrincipal: () => void }): ReactNode {
  const paths = useStore(useShallow((s) => (s.worktrees[project.id] ?? NO_WORKTREES).map((w) => w.path)))
  const signals = useStore(useShallow((s) => projectSignals(s.live, s.seen, paths)))
  const active = useStore((s) => activeProjectId(s.view, s.worktrees) === project.id)
  const hidden = useStore((s) => hiddenProject(s, project.id))
  const setView = useStore((s) => s.setView)
  const pinned = project.pinnedAt !== null
  const theme = themeById(useStore((s) => s.prefs.theme))
  const plate = plateColors(project.color, theme.ui, theme.kind)
  const chip = signals.waiting ? plate.pendingWait : plate.pendingRun

  if (hidden) return null
  return (
    <div
      // A raised plate in the project's color (neutral without one); colors and contrast come from plateColors.
      // Hover lightens through a background layer: a `filter` would make the row the containing block of the
      // fixed "Aparência" popover. The active project gets a focus-colored outline (a ring would fight the shadow).
      className={clsx(
        'group relative mb-1 flex h-[30px] items-center gap-1 rounded-[7px] border pr-1 pl-1 [--plate-hover:0] hover:[--plate-hover:0.06]',
        active && 'outline-[1.5px] outline-offset-1 outline-focus outline-solid'
      )}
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
        void openProjectMenu(project, { onNewDemand, onPrincipal })
      }}
    >
      <ProjectAppearance project={project} reload={reloadProjects} />
      <button
        className="flex h-full min-w-0 flex-1 items-center gap-1 text-left"
        aria-current={active ? 'page' : undefined}
        title={`Abrir ${project.name}`}
        onClick={() => setView({ kind: 'project', id: project.id })}
      >
        <span className="truncate text-[13px] font-semibold tracking-[0.01em]">{project.name}</span>
        {pinned && <Pin size={10} className="shrink-0 text-[var(--plate-muted)]" aria-label="Fixado" />}
        <span className="ml-auto flex shrink-0 items-center gap-1.5 pl-1 group-hover:hidden">
          {signals.running > 0 && (
            <span className="num flex items-center gap-1 text-[10.5px] font-semibold text-[var(--plate-muted)]" title={`${signals.running} rodando`}>
              <span className="size-1.5 rounded-full bg-run pulse-wait" />
              {signals.running}
            </span>
          )}
          {signals.pending > 0 && (
            <span
              // Plate colors, not the theme's: a wash of the state color over this plate, with ink checked against it.
              className="num rounded-full px-1.5 text-[10px] leading-4 font-semibold"
              style={{ background: chip.bg, color: chip.fg }}
              title={`${signals.pending} aguardando você ou com nova resposta`}
            >
              {signals.pending}
            </span>
          )}
        </span>
      </button>
      <span className="hidden shrink-0 items-center group-hover:flex">
        <IconButton label={pinned ? 'Desafixar' : 'Fixar no topo'} className={PLATE_BUTTON} onClick={() => setProjectPinned(project, pinTarget(project))}>
          {pinned ? <PinOff size={12} /> : <Pin size={12} />}
        </IconButton>
        <IconButton label="Novo chat" className={PLATE_BUTTON} onClick={() => newProjectChat(project)}>
          <Plus size={14} />
        </IconButton>
      </span>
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
