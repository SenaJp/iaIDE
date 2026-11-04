import { create } from 'zustand'
import { DEFAULT_PREFERENCES } from '@shared/preferences'
import type { LiveStatus, Preferences, Project, PtyInfo, Worktree } from '@shared/types'

export type View =
  | { kind: 'overview' }
  | { kind: 'worktree'; path: string }
  | { kind: 'config' }
  | { kind: 'settings' }
  | { kind: 'preferences' }
  /** `projectId` preselects the install target; `worktreePath` = the worktree it was opened from. */
  | { kind: 'marketplace'; projectId?: string; worktreePath?: string }
export type InspectorTab = 'sessions' | 'usage' | 'decisions' | 'config' | 'skills' | 'env'

interface State {
  projects: Project[]
  worktrees: Record<string, Worktree[]>
  expanded: Record<string, boolean>
  view: View
  inspectorTab: InspectorTab
  /** Session opened in the inspector (detail view), per worktree path. */
  openSession: Record<string, string | null>
  terminals: PtyInfo[]
  activePty: Record<string, string | null>
  exited: Record<string, number>
  live: Record<string, LiveStatus>
  prefs: Preferences

  setProjects: (p: Project[]) => void
  setWorktrees: (projectId: string, list: Worktree[]) => void
  toggleProject: (id: string, open?: boolean) => void
  setView: (v: View) => void
  setInspectorTab: (t: InspectorTab) => void
  setOpenSession: (wt: string, id: string | null) => void
  addTerminal: (t: PtyInfo) => void
  removeTerminal: (ptyId: string) => void
  /** Point a terminal at the session its claude switched to; `fresh` (after /clear) opens it as a new tab. */
  rebindTerminal: (ptyId: string, sessionId: string, fresh: boolean) => void
  markExited: (ptyId: string, code: number) => void
  setActivePty: (wt: string, ptyId: string | null) => void
  setLive: (s: LiveStatus) => void
  setPrefs: (p: Preferences) => void
}

export const useStore = create<State>((set) => ({
  projects: [],
  worktrees: {},
  expanded: {},
  view: { kind: 'overview' },
  inspectorTab: 'sessions',
  openSession: {},
  terminals: [],
  activePty: {},
  exited: {},
  live: {},
  prefs: DEFAULT_PREFERENCES,

  setProjects: (projects) => set({ projects }),
  setWorktrees: (projectId, list) => set((s) => ({ worktrees: { ...s.worktrees, [projectId]: list } })),
  toggleProject: (id, open) => set((s) => ({ expanded: { ...s.expanded, [id]: open ?? !s.expanded[id] } })),
  setView: (view) => set({ view }),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setOpenSession: (wt, id) => set((s) => ({ openSession: { ...s.openSession, [wt]: id } })),
  addTerminal: (t) => set((s) => ({ terminals: [...s.terminals, t], activePty: { ...s.activePty, [t.cwd]: t.ptyId } })),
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
  setLive: (st) => set((s) => ({ live: { ...s.live, [st.sessionId]: st } })),
  setPrefs: (prefs) => set({ prefs })
}))

/** Most urgent live state among sessions running inside a worktree. */
export function liveForPath(live: Record<string, LiveStatus>, path: string): LiveStatus | null {
  const rank = { waiting: 3, running: 2, idle: 1, exited: 0 } as const
  let best: LiveStatus | null = null
  for (const s of Object.values(live)) {
    if (s.cwd !== path && !s.cwd.startsWith(path + '/')) continue
    if (s.state === 'exited') continue
    if (!best || rank[s.state] > rank[best.state] || (rank[s.state] === rank[best.state] && s.at > best.at)) best = s
  }
  return best
}

export function findWorktree(worktrees: Record<string, Worktree[]>, path: string): Worktree | null {
  for (const list of Object.values(worktrees)) for (const w of list) if (w.path === path) return w
  return null
}

// Exposed for the dev automation driver (IAIDE_DRIVER); harmless in a local app.
;(window as unknown as { __iaideStore: typeof useStore }).__iaideStore = useStore
