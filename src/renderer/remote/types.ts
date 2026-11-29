import type { LiveStatus, Project, PtyInfo, Worktree } from '@shared/types'

/** `GET /api/state` (`RemoteState` in src/main/services/remote/server.ts). */
export interface RemoteState {
  ptys: PtyInfo[]
  live: Record<string, LiveStatus>
  projects: Project[]
  worktrees: Record<string, Worktree[]>
  theme: { ansi: string[]; ui: Record<string, string> }
}
