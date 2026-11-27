import { api, call } from '../../lib/api'
import { useStore } from '../../store'

export async function reloadTasks(): Promise<void> {
  const [tasks, sessions] = await Promise.all([call('tasks:list'), call('tasks:sessions')])
  useStore.getState().setTasks(tasks, sessions)
}

export function openTask(id: string): void {
  useStore.getState().setView({ kind: 'task', id })
}

/** "Rodar agora": main opens the chat and its `tasks:run` event shows it; throws when it cannot start. */
export function runTaskNow(id: string): Promise<void> {
  return call('tasks:runNow', id)
}

/** Task runs and task changes from main, once per app: a run's terminal joins the tabs, a "Rodar agora" also shows it. */
export function startTaskStream(): () => void {
  const offRun = api.on('tasks:run', ({ taskId, pty, focus }) => {
    const s = useStore.getState()
    s.addTerminal(pty)
    if (!focus) return
    s.setView({ kind: 'task', id: taskId })
    s.setActivePty(pty.cwd, pty.ptyId)
  })
  const offChanged = api.on('tasks:changed', () => void reloadTasks())
  return () => {
    offRun()
    offChanged()
  }
}
