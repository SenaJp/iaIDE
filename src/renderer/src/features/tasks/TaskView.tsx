import clsx from 'clsx'
import { FolderOpen, Play, Save, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { type ScheduledTask, type TaskDraft, type TaskSchedule, WEEKDAYS, fromLocalInput, scheduleLabel, toLocalInput } from '@shared/tasks'
import { Button, Empty, ErrorNote, Field, inputClass } from '../../components/ui'
import { call, errorText, useEvent, useQuery } from '../../lib/api'
import { homePath } from '../../lib/format'
import { useStore } from '../../store'
import { TerminalArea } from '../terminal/TerminalArea'
import { openTask, reloadTasks, runTaskNow } from './actions'
import { RunCard } from './TaskSection'

const KINDS: { kind: TaskSchedule['kind']; label: string }[] = [
  { kind: 'daily', label: 'Todo dia' },
  { kind: 'weekly', label: 'Dias da semana' },
  { kind: 'once', label: 'Uma vez' },
  { kind: 'manual', label: 'Manual' }
]

/** A task's screen: its form, its runs and the terminals in its folder; `id` "new" = an empty form. */
export function TaskView({ id }: { id: string }): ReactNode {
  const task = useStore((s) => s.tasks.find((t) => t.id === id) ?? null)
  if (id !== 'new' && !task) return <Empty title="Tarefa não encontrada">Ela pode ter sido excluída.</Empty>
  if (!task) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto max-w-xl px-6 py-6">
          <h1 className="mb-4 text-[15px] font-semibold text-ink">Nova tarefa</h1>
          <TaskForm task={null} />
        </div>
      </div>
    )
  }
  return (
    <Group orientation="horizontal" className="h-full">
      <Panel id="terminal" minSize={360} defaultSize="58">
        <TerminalArea cwd={task.cwd} />
      </Panel>
      <Separator className="w-px bg-line transition-colors hover:bg-focus data-[separator=active]:bg-focus" />
      <Panel id="task" minSize={340} defaultSize="42">
        <div className="h-full overflow-y-auto bg-panel px-5 py-5">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h1 className="min-w-0 truncate text-[15px] font-semibold text-ink">{task.name}</h1>
            <span className="num shrink-0 text-xs text-ink-faint">{scheduleLabel(task)}</span>
          </div>
          {task.lastError && (
            <div className="mb-4">
              <ErrorNote>{task.lastError}</ErrorNote>
            </div>
          )}
          <TaskForm task={task} />
          <TaskRunList task={task} />
        </div>
      </Panel>
    </Group>
  )
}

function TaskForm({ task }: { task: ScheduledTask | null }): ReactNode {
  const s0 = task?.schedule
  const [name, setName] = useState(task?.name ?? '')
  const [cwd, setCwd] = useState(task?.cwd ?? '')
  const [prompt, setPrompt] = useState(task?.prompt ?? '')
  const [kind, setKind] = useState<TaskSchedule['kind']>(s0?.kind ?? 'daily')
  const [time, setTime] = useState(s0 && 'time' in s0 ? s0.time : '18:00')
  const [days, setDays] = useState<number[]>(s0?.kind === 'weekly' ? s0.days : [1, 2, 3, 4, 5])
  const [once, setOnce] = useState(s0?.kind === 'once' ? toLocalInput(s0.at) : '')
  const [skipPermissions, setSkip] = useState(task?.skipPermissions ?? false)
  const [active, setActive] = useState(task?.active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function schedule(): TaskSchedule {
    if (kind === 'daily') return { kind, time }
    if (kind === 'weekly') return { kind, days: [...days].sort((a, b) => a - b), time }
    if (kind === 'once') return { kind, at: fromLocalInput(once) ?? NaN }
    return { kind }
  }

  async function pickFolder(): Promise<void> {
    const dir = await call('dialog:pickFolder', 'Escolha a pasta onde a tarefa roda')
    if (dir) setCwd(dir)
  }

  async function act(fn: () => Promise<void>): Promise<void> {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const save = (): Promise<void> =>
    act(async () => {
      const draft: TaskDraft = { id: task?.id, name, cwd, prompt, schedule: schedule(), skipPermissions, active }
      const saved = await call('tasks:save', draft)
      await reloadTasks()
      if (!task) openTask(saved.id)
    })

  const remove = (): Promise<void> =>
    act(async () => {
      if (!task || !(await call('tasks:delete', task.id))) return
      await reloadTasks()
      useStore.getState().setView({ kind: 'overview' })
    })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field label="Nome">
        <input autoFocus={!task} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Relatório do ClickUp" />
      </Field>
      <Field label="Pasta" hint="Numa pasta nova, rode uma vez com Rodar agora: o Claude pede para confiar nela.">
        <div className="flex gap-2">
          <input className={clsx(inputClass, 'font-mono')} value={cwd ? homePath(cwd) : ''} readOnly placeholder="Nenhuma pasta escolhida" title={cwd} />
          <Button type="button" onClick={() => void pickFolder()}>
            <FolderOpen size={13} /> Escolher pasta
          </Button>
        </div>
      </Field>
      <Field label="Prompt">
        <textarea
          className={clsx(inputClass, 'h-auto min-h-28 py-2 leading-[1.45]')}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ex.: Liste tudo que subiu no ClickUp hoje e envie o relatório ao meu gestor."
        />
      </Field>
      <Field label="Agenda">
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Tipo de agenda" className={clsx(inputClass, 'w-auto')} value={kind} onChange={(e) => setKind(e.target.value as TaskSchedule['kind'])}>
            {KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
          {(kind === 'daily' || kind === 'weekly') && (
            <input aria-label="Horário" type="time" className={clsx(inputClass, 'w-auto')} value={time} onChange={(e) => setTime(e.target.value)} />
          )}
          {kind === 'once' && (
            <input aria-label="Data e hora" type="datetime-local" className={clsx(inputClass, 'w-auto')} value={once} onChange={(e) => setOnce(e.target.value)} />
          )}
        </div>
        {kind === 'weekly' && (
          <div className="mt-2 flex flex-wrap gap-1">
            {WEEKDAYS.map((label, d) => {
              const on = days.includes(d)
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}
                  className={clsx('h-7 rounded-[5px] border px-2 text-xs', on ? 'border-focus bg-raised text-ink' : 'border-line text-ink-muted hover:text-ink')}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}
      </Field>
      <label className="mb-2 flex items-start gap-2 text-xs text-ink-muted">
        <input type="checkbox" className="mt-0.5" checked={skipPermissions} onChange={(e) => setSkip(e.target.checked)} />
        <span>
          Rodar sem pedir permissão
          <span className="block text-2xs text-ink-faint">Usa --dangerously-skip-permissions. Na primeira vez o Claude pede para confirmar o modo.</span>
        </span>
      </label>
      <label className="mb-4 flex items-center gap-2 text-xs text-ink-muted">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Ativa
      </label>
      {error && (
        <div className="mb-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          <Save size={13} /> Salvar
        </Button>
        {task && (
          <>
            <Button type="button" disabled={busy} onClick={() => void act(() => runTaskNow(task.id))}>
              <Play size={13} /> Rodar agora
            </Button>
            <Button type="button" variant="danger" disabled={busy} onClick={() => void remove()}>
              <Trash2 size={13} /> Excluir tarefa
            </Button>
          </>
        )}
      </div>
    </form>
  )
}

/** Every run of the task, newest first. */
function TaskRunList({ task }: { task: ScheduledTask }): ReactNode {
  const q = useQuery(() => call('tasks:runs', task.id), [task.id], { refreshOn: 'index' })
  useEvent('tasks:changed', () => q.reload())
  const runs = q.data ?? []
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-xs font-medium text-ink-muted">Execuções</h2>
      {runs.length === 0 ? (
        <p className="text-2xs text-ink-faint">Nenhuma execução ainda.</p>
      ) : (
        <ul className="space-y-1">
          {runs.map((r) => (
            <li key={r.sessionId}>
              <RunCard run={r} cwd={task.cwd} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
