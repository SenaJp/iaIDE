import clsx from 'clsx'
import { AlarmClock, ChevronRight, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { sectionOpen, withSectionToggled } from '@shared/sidebarCollapse'
import { type ScheduledTask, type TaskRun, scheduleLabel, sidebarRuns } from '@shared/tasks'
import type { SidebarSection } from '@shared/types'
import { IconButton, STATE_LABEL, stateColor } from '../../components/ui'
import { call, useEvent, useQuery } from '../../lib/api'
import { useStore } from '../../store'
import { openChat } from '../sessions/sessionMenu'
import { savePrefs } from '../settings/PreferencesView'
import { openTask } from './actions'

/** Title of a sidebar section; a click minimizes or shows its list, the header and its buttons stay. */
export function SectionTitle({ section, children }: { section: SidebarSection; children: ReactNode }): ReactNode {
  const open = useStore((s) => sectionOpen(s.prefs, section))
  return (
    <button
      aria-expanded={open}
      title={open ? `Minimizar ${children}` : `Mostrar ${children}`}
      onClick={() => void savePrefs(withSectionToggled(useStore.getState().prefs, section))}
      className="flex items-center gap-1 text-2xs font-medium text-ink-faint hover:text-ink-muted"
    >
      <ChevronRight size={11} className={clsx('transition-transform', open && 'rotate-90')} />
      {children}
    </button>
  )
}

/** "Tarefas" above "Projetos": each task with when it runs and its 3 newest runs. */
export function TaskSection(): ReactNode {
  const open = useStore((s) => sectionOpen(s.prefs, 'tasks'))
  const tasks = useStore((s) => s.tasks)
  return (
    <div className="shrink-0">
      <div className="flex items-center justify-between px-3 pt-2 pb-1">
        <SectionTitle section="tasks">Tarefas</SectionTitle>
        <IconButton label="Nova tarefa" onClick={() => openTask('new')}>
          <Plus size={14} />
        </IconButton>
      </div>
      {open && (
        <div className="max-h-[36vh] overflow-y-auto px-2 pb-1">
          {tasks.length === 0 && <p className="mx-1 mb-1 text-2xs text-ink-faint">Nenhuma tarefa. Use + para agendar um prompt.</p>}
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </div>
      )}
    </div>
  )
}

function TaskRow({ task }: { task: ScheduledTask }): ReactNode {
  const active = useStore((s) => s.view.kind === 'task' && s.view.id === task.id)
  return (
    <div className="mb-1">
      <button
        onClick={() => openTask(task.id)}
        title={task.lastError ?? task.cwd}
        className={clsx(
          'flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-[12.5px]',
          active ? 'bg-raised text-ink' : 'text-ink-muted hover:bg-raised/60 hover:text-ink'
        )}
      >
        <AlarmClock size={13} className={clsx('shrink-0', task.lastError && 'text-err')} />
        <span className="min-w-0 flex-1 truncate text-left">{task.name}</span>
        <span className="num shrink-0 text-[10.5px] text-ink-faint">{scheduleLabel(task)}</span>
      </button>
      <TaskRuns task={task} />
    </div>
  )
}

/** The task's newest runs as chat cards; "Ver todas" opens its screen. */
function TaskRuns({ task }: { task: ScheduledTask }): ReactNode {
  const q = useQuery(() => call('tasks:runs', task.id), [task.id], { refreshOn: 'index' })
  useEvent('tasks:changed', () => q.reload())
  const { shown, more } = sidebarRuns(q.data ?? [])
  if (!shown.length) return null
  return (
    <ul className="mt-1 ml-[11px] space-y-1 pl-1">
      {shown.map((r) => (
        <li key={r.sessionId}>
          <RunCard run={r} cwd={task.cwd} />
        </li>
      ))}
      {more && (
        <li>
          <button className="px-1 text-[11px] text-ink-faint hover:text-ink" onClick={() => openTask(task.id)}>
            Ver todas
          </button>
        </li>
      )}
    </ul>
  )
}

/** One run's chat: its title and live state; a click goes to its tab or resumes it on the task screen. */
export function RunCard({ run, cwd }: { run: TaskRun; cwd: string }): ReactNode {
  const live = useStore((s) => s.live[run.sessionId])
  const tab = useStore((s) => s.terminals.find((t) => t.sessionId === run.sessionId && s.exited[t.ptyId] === undefined)?.ptyId ?? null)
  const state = live?.state === 'exited' ? null : live?.state
  return (
    <button
      onClick={() => openChat({ sessionId: run.sessionId, cwd, ptyId: tab, indexed: true, pinned: false })}
      title={[run.title, state && STATE_LABEL[state], !tab && 'Retomar conversa'].filter(Boolean).join('\n')}
      className={clsx(
        'relative flex w-full flex-col gap-1 overflow-hidden rounded-[6px] border py-1.5 pr-1.5 pl-3 text-left transition-colors',
        state === 'waiting' ? 'border-wait/40 bg-wait/10 hover:bg-wait/15' : 'border-line-soft bg-ground/40 hover:border-line hover:bg-raised/60'
      )}
    >
      <span className={clsx('absolute top-1.5 bottom-1.5 left-1 w-[3px] rounded-full', state ? stateColor(state) : 'bg-transparent')} />
      <span className="line-clamp-2 text-[12.5px] leading-[1.35] break-words text-ink/90">{run.title}</span>
      {state && <span className="text-[11px] leading-none text-ink-faint">{STATE_LABEL[state]}</span>}
    </button>
  )
}
