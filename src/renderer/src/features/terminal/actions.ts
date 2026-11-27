import type { PtyMode } from '@shared/types'
import { call } from '../../lib/api'
import { type View, useStore } from '../../store'
import { disposeTerm } from './registry'

/**
 * Spawn a terminal in a worktree (claude new/resume or plain shell) and focus it, in `view` when given. On a task's
 * screen a terminal in the task's folder stays there; otherwise it opens its worktree.
 */
export async function openTerminal(cwd: string, mode: PtyMode, sessionId?: string, view?: View): Promise<void> {
  const info = await call('pty:spawn', { cwd, mode, sessionId, cols: 120, rows: 32 })
  const s = useStore.getState()
  s.addTerminal(info)
  const current = s.view
  const onTask = current.kind === 'task' && s.tasks.find((t) => t.id === current.id)?.cwd === cwd
  s.setView(view ?? (onTask ? current : { kind: 'worktree', path: cwd }))
}

/** Kill (if still running) and drop terminals, disposing their xterm instances. */
export function closeTerminals(ptyIds: string[]): void {
  for (const id of ptyIds) {
    const s = useStore.getState()
    if (s.exited[id] === undefined) void call('pty:kill', id)
    disposeTerm(id)
    s.removeTerminal(id)
  }
}
