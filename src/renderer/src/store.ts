import { create } from 'zustand'
import { type AttentionItem, type AttentionRoute, markAllRead, pushInbox, pushToast, readInbox, readInboxItem, seenOnLive } from '@shared/attention'
import { DEFAULT_PREFERENCES } from '@shared/preferences'
import type { PrincipalInfo } from '@shared/principalBranch'
import { activeAfterRemoteOpen } from '@shared/remote'
import type { ScheduledTask } from '@shared/tasks'
import type { LiveStatus, Preferences, Project, PtyInfo, Worktree } from '@shared/types'
import { backgroundOnly } from '@shared/waitReason'

export type View =
  | { kind: 'overview' }
  | { kind: 'project'; id: string }
  | { kind: 'worktree'; path: string }
  | { kind: 'config' }
  | { kind: 'settings' }
  | { kind: 'preferences' }
  /** `projectId` preselects the install target; `worktreePath` = the worktree it was opened from. */
  | { kind: 'marketplace'; projectId?: string; worktreePath?: string }
  | { kind: 'task'; id: string }
export type InspectorTab = 'sessions' | 'usage' | 'decisions' | 'config' | 'skills' | 'env'

interface State {
  projects: Project[]
  worktrees: Record<string, Worktree[]>
  /** Principal branch of each project, by project id. */
  principals: Record<string, PrincipalInfo>
  view: View
  inspectorTab: InspectorTab
  /** Session opened in the inspector (detail view), per worktree path. */
  openSession: Record<string, string | null>
  terminals: PtyInfo[]
  activePty: Record<string, string | null>
  exited: Record<string, number>
  live: Record<string, LiveStatus>
  /** Last time each chat was viewed (active tab of the open worktree, window focused), per session. */
  seen: Record<string, number>
  viewing: string | null
  /** Notification center, newest first. */
  inbox: AttentionItem[]
  /** Toasts on screen, oldest first. */
  toasts: AttentionItem[]
  /** Imported sound files (userData/sounds). */
  soundFiles: string[]
  prefs: Preferences
  /** "Limpar conversas e worktrees antigas" dialog; lives above the views, since the cleanup may remove the open worktree. */
  cleanupOpen: boolean
  /** Scheduled tasks, oldest first. */
  tasks: ScheduledTask[]
  /** Session id → task id of every task run, so its chat opens on the task screen. */
  taskSessions: Record<string, string>

  setProjects: (p: Project[]) => void
  setTasks: (tasks: ScheduledTask[], taskSessions: Record<string, string>) => void
  setWorktrees: (projectId: string, list: Worktree[]) => void
  setPrincipal: (projectId: string, info: PrincipalInfo) => void
  setView: (v: View) => void
  setInspectorTab: (t: InspectorTab) => void
  setOpenSession: (wt: string, id: string | null) => void
  addTerminal: (t: PtyInfo) => void
  /** A tab a paired device opened: joins the list, the folder's active tab stays. */
  addRemoteTerminal: (t: PtyInfo) => void
  removeTerminal: (ptyId: string) => void
  /** Point a terminal at the session its claude switched to; `fresh` (after /clear) opens it as a new tab. */
  rebindTerminal: (ptyId: string, sessionId: string, fresh: boolean) => void
  markExited: (ptyId: string, code: number) => void
  setActivePty: (wt: string, ptyId: string | null) => void
  setLive: (s: LiveStatus) => void
  /** Chat on screen (active tab of the open worktree, window focused). */
  setViewing: (sessionId: string | null) => void
  markSeen: (sessionId: string) => void
  /** Deliver an attention event to the in-app channels its route picked. */
  pushAttention: (item: AttentionItem, route: Pick<AttentionRoute, 'toast' | 'center'>) => void
  readInbox: (sessionId: string) => void
  readInboxItem: (id: string) => void
  markAllRead: () => void
  clearInbox: () => void
  dismissToast: (id: string) => void
  setSoundFiles: (files: string[]) => void
  setPrefs: (p: Preferences) => void
  setCleanupOpen: (open: boolean) => void
}

export const useStore = create<State>((set) => ({
  projects: [],
  worktrees: {},
  principals: {},
  view: { kind: 'overview' },
  inspectorTab: 'sessions',
  openSession: {},
  terminals: [],
  activePty: {},
  exited: {},
  live: {},
  seen: {},
  viewing: null,
  inbox: [],
  toasts: [],
  soundFiles: [],
  prefs: DEFAULT_PREFERENCES,
  cleanupOpen: false,
  tasks: [],
  taskSessions: {},

  setProjects: (projects) => set({ projects }),
  setTasks: (tasks, taskSessions) => set({ tasks, taskSessions }),
  setWorktrees: (projectId, list) => set((s) => ({ worktrees: { ...s.worktrees, [projectId]: list } })),
  setPrincipal: (projectId, info) => set((s) => ({ principals: { ...s.principals, [projectId]: info } })),
  setView: (view) => set({ view }),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setOpenSession: (wt, id) => set((s) => ({ openSession: { ...s.openSession, [wt]: id } })),
  // A task run reaches the renderer twice (its `tasks:run` event and `pty:list` after a reload): one tab.
  addTerminal: (t) =>
    set((s) => ({ terminals: s.terminals.some((x) => x.ptyId === t.ptyId) ? s.terminals : [...s.terminals, t], activePty: { ...s.activePty, [t.cwd]: t.ptyId } })),
  addRemoteTerminal: (t) =>
    set((s) => ({ terminals: s.terminals.some((x) => x.ptyId === t.ptyId) ? s.terminals : [...s.terminals, t], activePty: activeAfterRemoteOpen(s.activePty, t) })),
  removeTerminal: (ptyId) =>
    set((s) => {
      const t = s.terminals.find((x) => x.ptyId === ptyId)
      const terminals = s.terminals.filter((x) => x.ptyId !== ptyId)
      const activePty = { ...s.activePty }
      if (t && activePty[t.cwd] === ptyId) activePty[t.cwd] = terminals.filter((x) => x.cwd === t.cwd).pop()?.ptyId ?? null
      return { terminals, activePty }
    }),
  rebindTerminal: (ptyId, sessionId, fresh) =>
    set((s) => {
      const t = s.terminals.find((x) => x.ptyId === ptyId)
      if (!t) return {}
      const next = { ...t, sessionId }
      if (!fresh) return { terminals: s.terminals.map((x) => (x === t ? next : x)) }
      // New chat: the tab moves to the end and takes focus; the inspector drops the previous conversation.
      return {
        terminals: [...s.terminals.filter((x) => x !== t), next],
        activePty: { ...s.activePty, [t.cwd]: ptyId },
        openSession: s.openSession[t.cwd] === t.sessionId ? { ...s.openSession, [t.cwd]: null } : s.openSession
      }
    }),
  markExited: (ptyId, code) => set((s) => ({ exited: { ...s.exited, [ptyId]: code } })),
  setActivePty: (wt, ptyId) => set((s) => ({ activePty: { ...s.activePty, [wt]: ptyId } })),
  setLive: (st) => set((s) => ({ live: { ...s.live, [st.sessionId]: st }, seen: seenOnLive(s.seen, s.viewing, st) })),
  setViewing: (viewing) => set({ viewing }),
  markSeen: (sessionId) => set((s) => ({ seen: { ...s.seen, [sessionId]: Date.now() } })),
  pushAttention: (item, route) =>
    set((s) => ({ inbox: route.center ? pushInbox(s.inbox, item) : s.inbox, toasts: route.toast ? pushToast(s.toasts, item) : s.toasts })),
  // Skip the write when nothing changes: it runs on every view/live change of the viewed chat.
  readInbox: (sessionId) => set((s) => (s.inbox.some((x) => x.sessionId === sessionId && !x.read) ? { inbox: readInbox(s.inbox, sessionId) } : {})),
  readInboxItem: (id) => set((s) => ({ inbox: readInboxItem(s.inbox, id) })),
  markAllRead: () => set((s) => ({ inbox: markAllRead(s.inbox) })),
  clearInbox: () => set({ inbox: [] }),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
  setSoundFiles: (soundFiles) => set({ soundFiles }),
  setPrefs: (prefs) => set({ prefs }),
  setCleanupOpen: (cleanupOpen) => set({ cleanupOpen })
}))

/** Most urgent live state among sessions running inside a worktree. */
export function liveForPath(live: Record<string, LiveStatus>, path: string): LiveStatus | null {
  // Only background work left beats a stopped chat, never a running one.
  const rank = (s: LiveStatus): number => (backgroundOnly(s) ? 1.5 : { waiting: 3, running: 2, idle: 1, exited: 0 }[s.state])
  let best: LiveStatus | null = null
  for (const s of Object.values(live)) {
    if (s.cwd !== path && !s.cwd.startsWith(path + '/')) continue
    if (s.state === 'exited') continue
    if (!best || rank(s) > rank(best) || (rank(s) === rank(best) && s.at > best.at)) best = s
  }
  return best
}

/** Path of every listed worktree, to find which one owns a chat (`ownerPath`). */
export function worktreePaths(worktrees: Record<string, Worktree[]>): string[] {
  return Object.values(worktrees).flatMap((l) => l.map((w) => w.path))
}

export function findWorktree(worktrees: Record<string, Worktree[]>, path: string): Worktree | null {
  for (const list of Object.values(worktrees)) for (const w of list) if (w.path === path) return w
  return null
}

// Exposed for the dev automation driver (IAIDE_DRIVER); harmless in a local app.
;(window as unknown as { __iaideStore: typeof useStore }).__iaideStore = useStore
