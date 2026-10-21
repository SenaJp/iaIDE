import clsx from 'clsx'
import { ChevronRight, CircleDollarSign, FolderPlus, LayoutDashboard, Plus, Settings2, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import type { IndexStatus, Project, Worktree } from '@shared/types'
import { Button, IconButton, STATE_LABEL, stateColor } from '../../components/ui'
import { call, errorText, useEvent, useQuery } from '../../lib/api'
import { liveForPath, useStore } from '../../store'
import { NewDemandDialog } from './NewDemandDialog'

const NO_WORKTREES: Worktree[] = []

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
      <div className="drag flex h-[42px] shrink-0 items-center justify-end pr-3 pl-20">
        <span className="font-cond text-[13px] font-semibold tracking-wide text-ink-muted">iaIDE</span>
      </div>

      <nav className="px-2 pb-2">
        <NavItem active={view.kind === 'overview'} onClick={() => setView({ kind: 'overview' })} icon={<LayoutDashboard size={14} />}>
          Visão geral
        </NavItem>
      </nav>

      <div className="flex items-center justify-between px-3 pt-2 pb-1">
        <span className="text-2xs font-medium text-ink-faint">Projetos</span>
        <IconButton label="Adicionar projeto" onClick={addProject}>
          <FolderPlus size={14} />
        </IconButton>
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
        {projects.map((p) => (
          <ProjectGroup key={p.id} project={p} onNewDemand={() => setNewFor(p)} />
        ))}
      </div>

      <div className="border-t border-line px-2 py-2">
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
  const [confirm, setConfirm] = useState(false)

  return (
    <div className="mb-1.5">
      <div className="group flex h-7 items-center gap-1 rounded-[5px] pr-1 hover:bg-raised/50">
        <button className="flex min-w-0 flex-1 items-center gap-1 pl-1 text-left" onClick={() => toggle(project.id, !open)}>
          <ChevronRight size={13} className={clsx('shrink-0 text-ink-faint transition-transform', open && 'rotate-90')} />
          <span className="truncate text-[13px] font-medium">{project.name}</span>
          <span className="num ml-1 text-2xs text-ink-faint">{list.length}</span>
        </button>
        <IconButton
          label="Remover projeto do iaIDE"
          className="opacity-0 group-hover:opacity-100"
          onClick={() => (confirm ? call('projects:remove', project.id).then(reloadProjects) : setConfirm(true))}
          onMouseLeave={() => setConfirm(false)}
        >
          <Trash2 size={12} className={confirm ? 'text-err' : ''} />
        </IconButton>
        <IconButton label="Nova demanda" onClick={onNewDemand}>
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

/** A worktree "flight strip": colored state bar, demand title, branch, live activity. */
function Strip({ wt }: { wt: Worktree }): ReactNode {
  const active = useStore((s) => s.view.kind === 'worktree' && s.view.path === wt.path)
  const live = useStore((s) => liveForPath(s.live, wt.path))
  const termCount = useStore((s) => s.terminals.filter((t) => t.cwd === wt.path).length)
  const setView = useStore((s) => s.setView)
  const state = live?.state ?? null

  return (
    <button
      onClick={() => setView({ kind: 'worktree', path: wt.path })}
      className={clsx(
        'relative flex w-full items-stretch gap-2 rounded-[4px] py-1.5 pr-2 pl-0 text-left',
        active ? 'bg-raised' : 'hover:bg-raised/50'
      )}
    >
      <span className={clsx('w-[3px] shrink-0 rounded-full', stateColor(state), state === 'waiting' && 'pulse-wait')} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={clsx('truncate font-cond text-[13px] font-medium', active ? 'text-ink' : 'text-ink/90')}>{wt.title}</span>
          {wt.isMain && <span className="shrink-0 rounded-[3px] bg-line-soft px-1 text-[10px] text-ink-faint">principal</span>}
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
      {termCount > 0 && <span className="num self-center text-2xs text-ink-faint">{termCount}</span>}
    </button>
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
