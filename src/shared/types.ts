// Types shared between main, preload and renderer. Everything crossing IPC lives here.

export interface Project {
  id: string
  name: string
  repoPath: string
  createdAt: number
}

export interface Worktree {
  /** Absolute path; doubles as stable id. */
  path: string
  projectId: string
  branch: string | null
  head: string
  title: string
  isMain: boolean
  locked: boolean
  createdAt: number | null
}

export interface WorktreeStatus {
  dirty: number
  ahead: number
  behind: number
  upstream: string | null
}

export interface TokenTotals {
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
  costUsd: number
}

export interface SessionSummary extends TokenTotals {
  id: string
  cwd: string
  title: string
  gitBranch: string | null
  models: string[]
  startedAt: number
  lastAt: number
  messageCount: number
  toolCallCount: number
  subagentCount: number
  /** Cost reported by the CLI itself (`cost-state` line), when present. */
  cliCostUsd: number | null
  prUrl: string | null
}

export type TimelineKind = 'user' | 'assistant' | 'thinking' | 'tool_use' | 'tool_result' | 'system'

export interface TimelineItem {
  uuid: string
  kind: TimelineKind
  ts: number
  text: string
  toolName?: string
  toolUseId?: string
  isError?: boolean
  model?: string
  usage?: Omit<TokenTotals, 'costUsd'>
  /** For Agent/Task tool uses: the spawned subagent id, if resolved. */
  agentId?: string
}

export interface SubagentSummary extends TokenTotals {
  id: string
  sessionId: string
  agentType: string
  description: string
  parentToolUseId: string | null
  startedAt: number
  lastAt: number
  toolCallCount: number
  tools: Record<string, number>
  models: string[]
}

export type DecisionKind = 'plan' | 'question' | 'commit' | 'pr' | 'pinned'

export interface Decision {
  id: string
  sessionId: string
  kind: DecisionKind
  ts: number
  title: string
  body: string
  /** e.g. 'approved' | 'rejected' | 'answered' | 'pending' */
  status: string | null
  cwd: string
}

export type UsageGroupBy = 'day' | 'model' | 'session' | 'project' | 'worktree'

export interface UsageQuery {
  groupBy: UsageGroupBy
  projectId?: string
  worktreePath?: string
  sinceMs?: number
}

export interface UsageRow extends TokenTotals {
  key: string
  label: string
  messages: number
}

export type LiveState = 'running' | 'waiting' | 'idle' | 'exited'

export interface LiveStatus {
  sessionId: string
  cwd: string
  state: LiveState
  lastEvent: string
  lastTool: string | null
  at: number
}

export type McpScope = 'user' | 'local' | 'project' | 'plugin'

export interface McpServerInfo {
  name: string
  scope: McpScope
  source: string
  transport: string
  target: string
  enabled: boolean
}

export interface SkillInfo {
  name: string
  scope: 'user' | 'project' | 'plugin'
  path: string
  description: string
}

export interface HookInfo {
  event: string
  matcher: string
  command: string
  source: string
}

export interface ClaudeConfigView {
  cwd: string | null
  mcpServers: McpServerInfo[]
  skills: SkillInfo[]
  hooks: HookInfo[]
  permissions: { allow: string[]; deny: string[]; ask: string[]; defaultMode: string | null }
  plugins: { name: string; enabled: boolean }[]
  model: string | null
  settingsFiles: { path: string; exists: boolean }[]
}

export interface ModelPrice {
  /** USD per million tokens */
  input: number
  output: number
  cacheWrite5m: number
  cacheWrite1h: number
  cacheRead: number
}

export type PricingTable = Record<string, ModelPrice>

export type PtyMode = 'new' | 'resume' | 'shell'

export interface PtySpawnRequest {
  cwd: string
  mode: PtyMode
  sessionId?: string
  cols: number
  rows: number
}

export interface PtyInfo {
  ptyId: string
  cwd: string
  mode: PtyMode
  sessionId: string | null
  title: string
}

export interface IndexStatus {
  indexing: boolean
  filesIndexed: number
  filesTotal: number
  lastRunAt: number | null
}

/** Request/response channels: renderer -> main. */
export interface IpcApi {
  'projects:list': () => Project[]
  'projects:add': (repoPath: string) => Project
  'projects:remove': (id: string) => void
  'dialog:pickFolder': () => string | null

  'worktrees:list': (projectId: string) => Worktree[]
  'worktrees:create': (projectId: string, title: string, baseRef?: string) => Worktree
  'worktrees:remove': (path: string, force: boolean) => void
  'worktrees:status': (path: string) => WorktreeStatus
  'worktrees:refs': (projectId: string) => string[]

  'shell:open': (path: string, app: 'finder' | 'vscode' | 'cursor') => void
  'shell:openUrl': (url: string) => void

  'pty:spawn': (req: PtySpawnRequest) => PtyInfo
  'pty:write': (ptyId: string, data: string) => void
  'pty:resize': (ptyId: string, cols: number, rows: number) => void
  'pty:kill': (ptyId: string) => void
  'pty:list': () => PtyInfo[]

  'sessions:list': (filter: { worktreePath?: string; projectId?: string; limit?: number }) => SessionSummary[]
  'sessions:get': (sessionId: string) => SessionSummary | null
  'sessions:timeline': (sessionId: string, agentId?: string) => TimelineItem[]
  'sessions:subagents': (sessionId: string) => SubagentSummary[]

  'usage:query': (q: UsageQuery) => UsageRow[]

  'decisions:list': (filter: { sessionId?: string; projectId?: string; worktreePath?: string }) => Decision[]
  'decisions:pin': (sessionId: string, uuid: string, title: string, body: string) => void
  'decisions:unpin': (id: string) => void

  'config:get': (cwd: string | null) => ClaudeConfigView
  'config:mcpHealth': (cwd: string | null) => string

  'pricing:get': () => PricingTable
  'pricing:set': (table: PricingTable) => void

  'index:status': () => IndexStatus
  'index:rebuild': () => void

  'live:list': () => LiveStatus[]
}

/** Push events: main -> renderer. */
export interface IpcEvents {
  'pty:data': { ptyId: string; data: string }
  'pty:exit': { ptyId: string; exitCode: number }
  'index:changed': { sessionIds: string[] }
  'index:status': IndexStatus
  'live:status': LiveStatus
}

export type IpcChannel = keyof IpcApi
export type IpcEventName = keyof IpcEvents
