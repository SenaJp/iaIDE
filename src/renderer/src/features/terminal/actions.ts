import type { PtyMode } from '@shared/types'
import { call } from '../../lib/api'
import { useStore } from '../../store'

/** Spawn a terminal in a worktree (claude new/resume or plain shell) and focus it. */
export async function openTerminal(cwd: string, mode: PtyMode, sessionId?: string): Promise<void> {
  const info = await call('pty:spawn', { cwd, mode, sessionId, cols: 120, rows: 32 })
  const s = useStore.getState()
  s.addTerminal(info)
  s.setView({ kind: 'worktree', path: cwd })
}
