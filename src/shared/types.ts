// Types shared between main, preload and renderer. Everything crossing IPC lives here.
import type { AttentionItem } from './attention'
import type { BackgroundPref } from './backgrounds'
import type { CleanupPreview, CleanupResult } from './cleanup'
import type { MusicSettings } from './music'
import type { PrincipalInfo } from './principalBranch'
import type { PomodoroCommand, PomodoroSettings, PomodoroState } from './pomodoro'
import type { SoundPrefs } from './sounds'
import type { WaitReason } from './waitReason'
import type { InstallScope, InstalledPlugin, MarketItem, MarketSource, SkillSourceMeta } from './skillsMarket'
import type { ScheduledTask, TaskDraft, TaskRun } from './tasks'

export interface Project {
  id: string
  name: string
  repoPath: string
  createdAt: number
  /** Hex color marking the project in the sidebar; null = none. */
  color: string | null
  /** Epoch ms the project was pinned to the top of the sidebar; null = not pinned. */
  pinnedAt: number | null
  /** Emoji shown left of the project name; null = none. */
  emoji: string | null
  /** Branch picked as the project's principal; null = detected automatically. */
  principalBranch: string | null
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
  /** Folder is removed automatically once clean and without open terminals (the branch stays). */
  ephemeral: boolean
}

export interface WorktreeStatus {
  dirty: number
  ahead: number
  behind: number
  upstream: string | null
}

/** A `.env*` file at a worktree root. */
export interface EnvFileInfo {
  name: string
  size: number
  /** Tracked by git: secrets in it would be committed. */
  tracked: boolean
}

export interface EnvFileContent {
  text: string
  /** Modification time when read; passed back on write to detect edits made outside the app. */
  mtimeMs: number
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
  /** When the user pinned this chat in the sidebar; null = not pinned. */
  pinnedAt: number | null
  /** Started by Claude Code itself in the background (`sessionKind: "bg"`), not by the user. */
  background: boolean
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
  /** Why a `waiting` session waits (null otherwise; a text wait also needs no hook beyond `Stop`). */
  wait: WaitReason | null
  /** Ids of subagents and tasks the last `Stop` left running in the background. */
  background: string[]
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
  /** Plugin id (`name@marketplace`) of a plugin skill. */
  plugin?: string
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

export interface PricingUpdate {
  table: PricingTable
  added: string[]
  changed: string[]
}

/** User profile preferences, persisted in the kv table and applied live. */
/** Sidebar sections that minimize by their title. */
export type SidebarSection = 'tasks' | 'projects'

export interface Preferences {
  notifications: {
    /** Desktop (system) notifications. */
    enabled: boolean
    /** Claude asks for permission or input (hook `Notification`). */
    onAttention: boolean
    /** System sound of a desktop notification. */
    sound: boolean
    /** Also notify while the iaIDE window is focused. */
    whenFocused: boolean
    /** Pending chats (waiting + unread) as the Dock icon's number. */
    dockBadge: boolean
    /** Dock icon bounces once for a waiting chat while the window is not focused. */
    dockBounce: boolean
    toasts: boolean
    /** Notification center (bell in the sidebar). */
    center: boolean
    /** The app's own sound per event (`sounds`). */
    appSound: boolean
    sounds: SoundPrefs
  }
  /** Id from src/shared/themes.ts. */
  theme: string
  terminalFontSize: number
  /** Default for "Abrir o Claude na worktree ao criar" in the new-demand dialog. */
  openClaudeOnCreate: boolean
  /** Right-hand inspector (conversations, usage, ...) in the worktree view. */
  showInspector: boolean
  /** Left sidebar (projects, chats, widgets); toggled by its header button or ⌘B. */
  showSidebar: boolean
  /** Sidebar lists only projects with a chat in flight (running, waiting, unread). */
  sidebarRunningOnly: boolean
  /** Sidebar sections minimized by a click on their title; kept across restarts. */
  collapsedSections: SidebarSection[]
  /** How the project view lays out its chats, for every project. */
  projectLayout: ProjectLayout
  pomodoro: PomodoroSettings
  background: BackgroundPref
  music: MusicSettings
  /** GitHub `owner/repo` list browsed by the Marketplace "GitHub" tab. */
  skillRepos: string[]
  /** "Limpar conversas e worktrees antigas" takes what is idle for more than this many days (1–3650). */
  cleanupDays: number
  /** Run that cleanup once each time the app starts. */
  autoCleanup: boolean
  /** "Acesso remoto": the Mac serves paired phones and tablets on the network; off by default. */
  remoteAccess: boolean
}

export type ProjectLayout = 'grid' | 'list'

/** Native context-menu entry. `checked` renders a checkmark; an item with `submenu` is a parent, not clickable. */
export type MenuItem = { id: string; label: string; enabled?: boolean; checked?: boolean; submenu?: MenuItem[] } | { separator: true }

export type PtyMode = 'new' | 'resume' | 'shell'

export interface PtySpawnRequest {
  cwd: string
  mode: PtyMode
  sessionId?: string
  cols: number
  rows: number
  /** New chat only: sent as the first message (scheduled tasks). */
  prompt?: string
  /** New chat only: start claude with `--dangerously-skip-permissions`. */
  skipPermissions?: boolean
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

/** One Marketplace tab: its items, plus per-repo failures of the GitHub tab (the other repos still list). */
export interface MarketList {
  items: MarketItem[]
  errors: string[]
}

/** What is already installed, for the "Instalada (...)" / "Instalado (...)" badges. */
export interface MarketStatus {
  /** Skill folders (with SKILL.md) in `<claudeHome>/skills`. */
  global: string[]
  /** Skill folders in `<repoPath>/.claude/skills` of the chosen project ([] without one). */
  project: string[]
  /** Real path of the project's repo, to match plugin installs (the CLI reports resolved paths). */
  projectRealPath: string | null
  /** From `claude plugin list --json`, when asked; null when not asked or when the CLI failed. */
  plugins: InstalledPlugin[] | null
  pluginsError: string | null
}

/** A skill with `.iaide-source.json`, and the version its source publishes now (null when the check failed). */
export interface SkillUpdateInfo {
  scope: 'user' | 'project'
  name: string
  meta: SkillSourceMeta
  remote: string | null
}

/**
 * Marketplace and Skills tab channels. The renderer sends project ids, worktree roots and skill names; main
 * builds every path to write or remove. Confirmations (replace, remove, uninstall, declared command) are native dialogs in main.
 */
export interface MarketIpcApi {
  /** Catalog of one tab. skills.sh searches `query`; GitHub reads the repos in preferences; `force` skips the 1 h cache. */
  'market:list': (source: MarketSource, opts: { query?: string; force?: boolean }) => MarketList
  /** Text of the item's remote SKILL.md. */
  'market:skillMd': (item: MarketItem) => string
  /** Installs a skill; asks first when the destination already has it. Null = cancelled. `dest` = 'global' or the project name. */
  'market:install': (item: MarketItem, scope: InstallScope) => { name: string; dest: string } | null
  'market:status': (projectId: string | null, withPlugins: boolean) => MarketStatus
  /** CLI message; null = the declared command was refused. Throws the CLI message on failure. */
  'plugins:install': (pluginId: string, scope: InstallScope) => string | null
  'plugins:update': (pluginId: string, scope: InstalledPlugin['scope'], projectId: string | null) => string
  /** Asks first; null = cancelled. */
  'plugins:uninstall': (pluginId: string, scope: InstalledPlugin['scope'], projectId: string | null) => string | null
  'plugins:addMarketplace': (source: string) => string
  /** Skills Claude Code loads in a known worktree (same list as `config:get`). */
  'skills:list': (root: string) => SkillInfo[]
  'skills:read': (root: string, scope: SkillInfo['scope'], name: string) => string
  /** Asks "Mover <nome> para a Lixeira?"; false = cancelled. */
  'skills:remove': (root: string, scope: 'user' | 'project', name: string) => boolean
  /** Remote version of every skill of the worktree that has `.iaide-source.json`. */
  'skills:updates': (root: string) => SkillUpdateInfo[]
  /** Downloads the current version over the installed one (old folder to the Trash); asks first. False = cancelled. */
  'skills:update': (root: string, scope: 'user' | 'project', name: string) => boolean
}

/** Request/response channels: renderer -> main. */
export interface IpcApi extends MarketIpcApi {
  'projects:list': () => Project[]
  'projects:add': (repoPath: string) => Project
  'projects:remove': (id: string) => void
  'projects:setColor': (id: string, color: string | null) => void
  'projects:setPinned': (id: string, pinned: boolean) => void
  /** First emoji grapheme of the text, or null to clear; throws 'Emoji inválido' otherwise. */
  'projects:setEmoji': (id: string, emoji: string | null) => void
  /** A local branch, or null for automatic; throws 'Branch local não encontrada: {nome}' otherwise. */
  'projects:setPrincipal': (id: string, branch: string | null) => void
  /** README at the project's root (see `readProjectReadme`); null when there is none or it cannot be read. */
  'projects:readme': (id: string) => { file: string; markdown: string } | null
  /** `message` = the picker's prompt; "Escolha um repositório git" by default. */
  'dialog:pickFolder': (message?: string) => string | null

  'tasks:list': () => ScheduledTask[]
  /** Creates (no `id`) or updates a task; throws the spec's validation message. */
  'tasks:save': (draft: TaskDraft) => ScheduledTask
  /** Removes a task after a native confirm; false = cancelled. */
  'tasks:delete': (id: string) => boolean
  /** Runs a task now (paused or manual too); throws when it cannot start. */
  'tasks:runNow': (id: string) => void
  /** Every run of a task, newest first. */
  'tasks:runs': (id: string) => TaskRun[]
  /** Session id → task id of every run. */
  'tasks:sessions': () => Record<string, string>

  'worktrees:list': (projectId: string) => Worktree[]
  /** `isolated` = a new worktree folder (ephemeral); otherwise a new branch checked out in the main repo. */
  'worktrees:create': (projectId: string, title: string, baseRef: string | undefined, isolated: boolean) => Worktree
  'worktrees:remove': (path: string, force: boolean) => void
  'worktrees:status': (path: string) => WorktreeStatus
  'worktrees:refs': (projectId: string) => string[]
  'worktrees:root': (projectId: string) => string
  'worktrees:principal': (projectId: string) => PrincipalInfo
  /** Local branch names, for the principal branch dialog. */
  'worktrees:branches': (projectId: string) => string[]
  /** Checks out the principal in the root folder; refuses a root with uncommitted changes. */
  'worktrees:checkoutPrincipal': (projectId: string) => Worktree[]
  'worktrees:mainBranch': (projectId: string) => string

  'shell:open': (path: string, app: 'finder' | 'vscode' | 'cursor') => void
  'shell:openUrl': (url: string) => void
  /** Show a native context menu at the cursor; resolves with the clicked item's id, or null if dismissed. */
  'menu:popup': (items: MenuItem[]) => string | null
  /** System clipboard through main: works even when the window is not focused (e.g. right after a native menu). */
  'clipboard:read': () => string
  'clipboard:write': (text: string) => void
  /** Native warning dialog; true when the user confirms. */
  'dialog:confirm': (message: string, detail: string, confirmLabel: string) => boolean

  'pty:spawn': (req: PtySpawnRequest) => PtyInfo
  'pty:write': (ptyId: string, data: string) => void
  'pty:resize': (ptyId: string, cols: number, rows: number) => void
  'pty:kill': (ptyId: string) => void
  'pty:list': () => PtyInfo[]
  /** Output each PTY made while no window listened (ptyId → text); from now on it is sent as it comes. */
  'pty:takeHeld': () => Record<string, string>

  'sessions:list': (filter: { worktreePath?: string; projectId?: string; limit?: number; pinnedFirst?: boolean; sidebar?: boolean }) => SessionSummary[]
  'sessions:get': (sessionId: string) => SessionSummary | null
  'sessions:timeline': (sessionId: string, agentId?: string) => TimelineItem[]
  'sessions:subagents': (sessionId: string) => SubagentSummary[]
  /** Full (unclipped) text of one timeline item; null if not found. */
  'sessions:itemText': (sessionId: string, itemUuid: string, agentId?: string) => string | null
  'sessions:pin': (sessionId: string, pinned: boolean) => void
  'sessions:rename': (sessionId: string, title: string | null) => void
  /** Asks for confirmation, ends its terminals and moves the transcript to the Trash. False = cancelled. */
  'sessions:delete': (sessionId: string) => boolean
  /** Trash every chat of a worktree (after a native confirm); returns the deleted session ids, [] if cancelled. */
  'sessions:deleteAll': (worktreePath: string) => string[]
  'sessions:reveal': (sessionId: string) => void

  /**
   * What "Limpar conversas e worktrees antigas" would take over every project. `pending` = the renderer's waiting/unread
   * chats and `tabs` = the session ids of its chat tabs, exited ones included; both stay.
   */
  'cleanup:preview': (days: number, pending: Record<string, 'waiting' | 'unread'>, tabs: string[]) => CleanupPreview
  /** Recomputes the preview and cleans it: removes worktrees with their branch, trashes chats. */
  'cleanup:run': (days: number, pending: Record<string, 'waiting' | 'unread'>, tabs: string[]) => CleanupResult

  'usage:query': (q: UsageQuery) => UsageRow[]

  'decisions:list': (filter: { sessionId?: string; projectId?: string; worktreePath?: string }) => Decision[]
  'decisions:pin': (sessionId: string, uuid: string, title: string, body: string) => void
  'decisions:unpin': (id: string) => void

  'config:get': (cwd: string | null) => ClaudeConfigView
  'config:mcpHealth': (cwd: string | null) => string

  /** `.env*` files at the root of a known worktree. */
  'env:list': (root: string) => EnvFileInfo[]
  'env:read': (root: string, name: string) => EnvFileContent
  /** `expectedMtimeMs` = null creates the file (fails if it exists). Returns the new content stamp. */
  'env:write': (root: string, name: string, text: string, expectedMtimeMs: number | null) => EnvFileContent
  /** `.env*` names the project's main worktree has and this worktree lacks. */
  'env:copyable': (root: string) => string[]
  'env:copyFromMain': (root: string, name: string) => void

  'pricing:get': () => PricingTable
  'pricing:set': (table: PricingTable) => void
  /** Download current prices, merge them into the saved table and reprice history. */
  'pricing:update': () => PricingUpdate

  'preferences:get': () => Preferences
  'preferences:set': (prefs: Preferences) => void
  'notifications:test': () => boolean
  /** Pending chats (waiting + unread); main shows it on the Dock only while `dockBadge` is on. */
  'attention:badge': (count: number) => void
  /** Session of the chat the user is looking at (active tab, window focused); null = none. */
  'attention:viewing': (sessionId: string | null) => void
  /** Chat a notification click asked for before this window existed; taken once. */
  'attention:takePending': () => { sessionId: string; cwd: string } | null
  /** Cleanup items made while no renderer listened (app start, window closed); taken once, later ones arrive as `attention:event`. */
  'attention:takeHeld': () => AttentionItem[]

  /** File names in userData/sounds. */
  'sounds:list': () => string[]
  /** Copy a picked sound into the profile; returns its file name, or null if cancelled. Throws a user-facing message. */
  'sounds:import': () => string | null
  'sounds:remove': (name: string) => void

  /** Copy a picked image into the profile; returns its file name, or null if cancelled. Throws a user-facing message. */
  'background:pickFile': () => string | null
  /** Download an https image into the profile; returns its file name. Throws a user-facing message. */
  'background:fromUrl': (url: string) => string

  'pomodoro:get': () => PomodoroState
  'pomodoro:command': (cmd: PomodoroCommand) => PomodoroState

  'index:status': () => IndexStatus
  'index:rebuild': () => void

  'live:list': () => LiveStatus[]

  'remote:status': () => RemoteStatus
  /** Turns "Acesso remoto" on or off and saves the result in the preferences (off again when a port is busy). */
  'remote:setEnabled': (on: boolean) => RemoteStatus
  'remote:revoke': (deviceId: string) => void
}

/** Push events: main -> renderer. */
export interface IpcEvents {
  'pty:data': { ptyId: string; data: string }
  'pty:exit': { ptyId: string; exitCode: number }
  /** The claude inside a PTY switched sessions; `fresh` = started a new chat via /clear. */
  'pty:session': { ptyId: string; sessionId: string; fresh: boolean }
  'index:changed': { sessionIds: string[] }
  'index:status': IndexStatus
  'live:status': LiveStatus
  /** Worktrees of a project changed outside a renderer request (e.g. an ephemeral one was cleaned up). */
  'worktrees:changed': { projectId: string; removed: string[] }
  'pomodoro:state': PomodoroState
  /** A skill was installed, replaced or removed (`root` = the skills dir's owner: claudeHome or the repo/worktree). */
  'skills:changed': { scope: 'global' | 'project'; root: string }
  /** A hook `Notification` (not the idle reminder) or `Stop` whose trigger is on; the renderer routes the in-app channels. */
  'attention:event': AttentionItem
  /** The user clicked a desktop notification: open that chat. */
  'attention:open': { sessionId: string; cwd: string }
  /** Tasks or their runs changed. */
  'tasks:changed': { taskId: string | null }
  /** A task run opened a terminal; `focus` = show it ("Rodar agora"). */
  'tasks:run': { taskId: string; pty: PtyInfo; focus: boolean }
  /** Remote access, its devices or their connections changed: read `remote:status` again. */
  'remote:changed': { reason: 'access' | 'devices' | 'connections' }
  /** A paired device opened a chat: it joins the tabs without taking the focus. */
  'remote:opened': { pty: PtyInfo }
}

export interface RemoteDevice {
  id: string
  name: string
  createdAt: number
  lastSeen: number | null
  connected: boolean
}

export interface RemoteStatus {
  enabled: boolean
  /** Why turning on failed ("Porta 47100 em uso"); null otherwise. */
  error: string | null
  addresses: string[]
  /** SHA-256 of the iaIDE CA, `AB:CD:…`; null while remote access is off. */
  fingerprint: string | null
  token: { value: string; expiresAt: number } | null
  devices: RemoteDevice[]
}

export type IpcChannel = keyof IpcApi
export type IpcEventName = keyof IpcEvents
