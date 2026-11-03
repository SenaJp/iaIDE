import type { PtyMode } from '@shared/types'
import { call } from '../../lib/api'
import { useStore } from '../../store'
import { disposeTerm } from './registry'

/** Spawn a terminal in a worktree (claude new/resume or plain shell) and focus it. */
export async function openTerminal(cwd: string, mode: PtyMode, sessionId?: string): Promise<void> {
  const info = await call('pty:spawn', { cwd, mode, sessionId, cols: 120, rows: 32 })
  const s = useStore.getState()
  s.addTerminal(info)
  s.setView({ kind: 'worktree', path: cwd })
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
