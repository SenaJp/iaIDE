import { chatMenuFor, worktreeContaining } from '@shared/menus'
import { chatDestination } from '@shared/tasks'
import { call, copyText } from '../../lib/api'
import { useStore } from '../../store'
import { savePrefs } from '../settings/PreferencesView'
import { closeTerminals, openTerminal } from '../terminal/actions'

export interface ChatRef {
  sessionId: string
  /** Worktree (or folder) the conversation runs in. */
  cwd: string
  /** Open tab running this conversation, if any. */
  ptyId: string | null
  /** Has a transcript in the index (details/pin/rename/reveal/delete only apply then). */
  indexed: boolean
  pinned: boolean
}

/** The worktree that contains `cwd`, so a chat started in a subfolder still opens its demand. */
export function worktreeOf(cwd: string): string {
  return worktreeContaining(Object.values(useStore.getState().worktrees).flatMap((l) => l.map((w) => w.path)), cwd)
}

export function shellQuote(s: string): string {
  return /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`
}

/** Go to the chat's tab, or resume it in a new one; a task run opens on its task's screen. */
export function openChat(c: ChatRef): void {
  const s = useStore.getState()
  const dest = chatDestination(c.sessionId, c.cwd, s.taskSessions, worktreeOf)
  if (dest.kind === 'task') {
    const view = { kind: 'task', id: dest.id } as const
    if (!c.ptyId) return void openTerminal(c.cwd, 'resume', c.sessionId, view)
    s.setView(view)
    s.setActivePty(c.cwd, c.ptyId)
    return
  }
  const path = dest.path
  if (c.ptyId) {
    s.setView({ kind: 'worktree', path })
    s.setActivePty(path, c.ptyId)
  } else {
    void openTerminal(path, 'resume', c.sessionId)
  }
}

export function showChatDetails(c: ChatRef): void {
  const s = useStore.getState()
  const path = worktreeOf(c.cwd)
  s.setView({ kind: 'worktree', path })
  s.setOpenSession(path, c.sessionId)
  s.setInspectorTab('sessions')
  if (!s.prefs.showInspector) void savePrefs({ ...s.prefs, showInspector: true })
}

/** Ask for confirmation, trash the transcript and drop its tabs. False = cancelled. */
export async function deleteChat(c: ChatRef): Promise<boolean> {
  if (!(await call('sessions:delete', c.sessionId))) return false
  const s = useStore.getState()
  closeTerminals(s.terminals.filter((t) => t.sessionId === c.sessionId).map((t) => t.ptyId))
  const path = worktreeOf(c.cwd)
  if (s.openSession[path] === c.sessionId) s.setOpenSession(path, null)
  return true
}

/**
 * Right-click menu of a conversation. `onRename` only where an inline editor exists (the sidebar);
 * `onChanged` re-fetches a list that does not follow `index:changed` on its own.
 */
export async function openChatMenu(c: ChatRef, opts: { onRename?: () => void; onChanged?: () => void } = {}): Promise<void> {
  const ptyId = c.ptyId ?? useStore.getState().terminals.find((t) => t.sessionId === c.sessionId)?.ptyId ?? null
  const chat = { ...c, ptyId }
  const choice = await call('menu:popup', chatMenuFor({ hasTab: ptyId !== null, indexed: c.indexed, pinned: c.pinned }, opts))
  if (choice === 'open') openChat(chat)
  else if (choice === 'details') showChatDetails(chat)
  else if (choice === 'pin') {
    await call('sessions:pin', c.sessionId, !c.pinned)
    opts.onChanged?.()
  } else if (choice === 'rename') opts.onRename?.()
  else if (choice === 'copyId') await copyText(c.sessionId)
  else if (choice === 'copyResume') await copyText(`cd ${shellQuote(worktreeOf(c.cwd))} && claude --resume ${c.sessionId}`)
  else if (choice === 'reveal') await call('sessions:reveal', c.sessionId)
  else if (choice === 'close' && ptyId) closeTerminals([ptyId])
  else if (choice === 'delete' && (await deleteChat(chat))) opts.onChanged?.()
}
