import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, Menu, Notification, app, clipboard, dialog, ipcMain, nativeTheme, net, protocol, safeStorage, shell } from 'electron'
import { INBOX_MAX, attentionOf, routeAttention, type AttentionItem, type Pending } from '@shared/attention'
import { type CleanupResult, pendingSessions } from '@shared/cleanup'
import { cleanupMessage, sweepEveryMs } from '@shared/worktreeCleanup'
import { BACKGROUND_SCHEME, IMAGE_EXTENSIONS, sanitizeBackground } from '@shared/backgrounds'
import { isExternalUrl, navigationAction } from '@shared/links'
import { DEFAULT_PRICING, PRICES_URL, parseLitellmPrices, samePrice } from '@shared/pricing'
import { prefsToStore, withDefaults } from '@shared/preferences'
import { SKM_ERR, type CliResult } from '@shared/skillsMarket'
import { SOUND_EXTENSIONS, SOUND_SCHEME } from '@shared/sounds'
import { deleteConfirmMessage, isBusyState } from '@shared/tasks'
import { themeById } from '@shared/themes'
import type { IpcApi, IpcEventName, IpcEvents, Preferences, PricingTable, PtyInfo, RemoteStatus, UsageQuery } from '@shared/types'
import { kvGet, kvSet, openDb } from './db'
import { type ChatTarget, openFromNotification } from './services/notifyClick'
import { HeldItems } from './services/heldItems'
import { UserBackgrounds, downloadImage, resolveBackgroundPath } from './services/backgrounds'
import { CleanupService } from './services/cleanup'
import { readClaudeConfig } from './services/claudeConfig'
import { readProjectReadme } from './services/readme'
import { EnvFiles } from './services/envFiles'
import { popupMenu } from './services/menu'
import { ProjectService, WorktreeService, git } from './services/git'
import { HookBridge, rebindsTab } from './services/hookBridge'
import { PomodoroService } from './services/pomodoro'
import { StartupCleanup, startThenClean } from './services/startupCleanup'
import { PluginCli, shellQuote } from './services/pluginCli'
import { PtyService, cleanEnv } from './services/pty'
import { PtyHold } from './services/ptyHold'
import { RemoteAccess } from './services/remote/access'
import { RemoteCerts, type StoredCa, mobileconfig } from './services/remote/certs'
import { DeviceStore } from './services/remote/devices'
import { TermMirror } from './services/remote/mirror'
import { type RemoteApi, RemoteServer } from './services/remote/server'
import { staticSource } from './services/remote/static'
import { PairingTokens } from './services/remote/tokens'
import { SchedulerService } from './services/scheduler'
import { TaskStore, isDir } from './services/taskStore'
import { Queries } from './services/queries'
import { SkillInstaller, readBodyLimited } from './services/skillInstaller'
import { MarketCatalog } from './services/skillsMarket'
import { SkillsService } from './services/skillsService'
import { UserSounds, resolveSoundPath } from './services/sounds'
import { Indexer } from './services/transcripts/indexer'
import { TranscriptWatcher } from './services/transcripts/watcher'
import icon from '../../resources/icon.png?asset'

const claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')
const claudeJson = process.env.CLAUDE_CONFIG_DIR ? path.join(claudeHome, '.claude.json') : path.join(os.homedir(), '.claude.json')

let win: BrowserWindow | null = null

// Dev/test hooks: isolated profile and an optional automation driver (used for screenshots / e2e).
// The profile folder keeps its original name so renaming the product never orphans existing data.
app.setPath('userData', process.env.IAIDE_USER_DATA || path.join(app.getPath('appData'), 'iaIDE'))

// Background images and user sounds reach the renderer only through these schemes, so the CSP never has to allow file: or remote hosts.
protocol.registerSchemesAsPrivileged([
  { scheme: BACKGROUND_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: SOUND_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

function send<E extends IpcEventName>(event: E, payload: IpcEvents[E]): void {
  if (win && !win.isDestroyed()) win.webContents.send(event, payload)
}

// The start sweep runs before the window exists, and the timer keeps running with the macOS window closed.
const cleanupItems = new HeldItems<AttentionItem>((item) => send('attention:event', item), INBOX_MAX)
// Same for terminal output: a scheduled task may run with the window closed.
const ptyOutput = new PtyHold((ptyId, data) => send('pty:data', { ptyId, data }))

function applyNativeTheme(themeId: string): void {
  const t = themeById(themeId)
  nativeTheme.themeSource = t.kind
  win?.setBackgroundColor(t.ui.ground)
}

function createWindow(themeId: string): void {
  win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    backgroundColor: themeById(themeId).ui.ground,
    icon,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.once('ready-to-show', () => win?.show())
  // Until this renderer takes the held cleanup items it is not listening.
  win.webContents.on('did-start-loading', () => {
    cleanupItems.hold()
    ptyOutput.hold()
  })
  win.on('closed', () => {
    cleanupItems.hold()
    ptyOutput.hold()
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalUrl(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  const indexHtml = path.join(__dirname, '../renderer/index.html')
  const appUrl = process.env.ELECTRON_RENDERER_URL ?? pathToFileURL(indexHtml).href
  // A link without its own handler would navigate the window away from the app.
  win.webContents.on('will-navigate', (e, url) => {
    const action = navigationAction(url, appUrl)
    if (action === 'allow') return
    e.preventDefault()
    if (action === 'open') shell.openExternal(url)
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(indexHtml)
}

// Shown notifications stay referenced until clicked or closed: macOS drops the click handler of a collected one.
const shownNotifications = new Set<Notification>()

function notify(title: string, body: string, silent: boolean, onClick?: () => void): boolean {
  if (!Notification.isSupported()) return false
  const n = new Notification({
    title,
    body,
    silent,
    // macOS always uses the bundle icon; there `icon` would only add a duplicate thumbnail.
    ...(process.platform === 'darwin' ? {} : { icon })
  })
  shownNotifications.add(n)
  n.on('close', () => shownNotifications.delete(n))
  n.on('click', () => {
    shownNotifications.delete(n)
    onClick?.()
  })
  n.show()
  return true
}

function loginShell(cwd: string, command: string, timeout = 90_000): Promise<string> {
  const sh = process.env.SHELL || '/bin/zsh'
  return new Promise((resolve) => {
    execFile(sh, ['-l', '-i', '-c', command], { cwd, timeout, maxBuffer: 4 * 1024 * 1024, env: cleanEnv(process.env) }, (err, stdout, stderr) => {
      const out = `${stdout}${stderr ? `\n${stderr}` : ''}`.trim()
      resolve(err && !out ? String(err.message) : out)
    })
  })
}

/** `claude ...` argv through the user's login shell (its PATH), every argument single-quoted. */
function runCli(cwd: string | null, argv: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const sh = process.env.SHELL || '/bin/zsh'
  return new Promise((resolve) => {
    execFile(
      sh,
      ['-l', '-i', '-c', shellQuote(argv)],
      // `plugin list --available --json` prints a few MB.
      { cwd: cwd ?? os.homedir(), timeout: 180_000, maxBuffer: 64 * 1024 * 1024, env: cleanEnv(process.env) },
      (err, stdout, stderr) => {
        const code = err ? (typeof err.code === 'number' ? err.code : 1) : 0
        resolve({ code, stdout: String(stdout), stderr: String(stderr) || (err && !stdout ? err.message : '') })
      }
    )
  })
}

/** Token of the GitHub CLI (`gh auth token`), or null when gh is missing or logged out. */
function ghAuthToken(): Promise<string | null> {
  const sh = process.env.SHELL || '/bin/zsh'
  return new Promise((resolve) => {
    execFile(sh, ['-l', '-i', '-c', 'gh auth token'], { cwd: os.homedir(), timeout: 15_000, env: cleanEnv(process.env) }, (err, stdout) => {
      const token = String(stdout).trim().split('\n').pop()?.trim() ?? ''
      resolve(!err && /^[A-Za-z0-9_]+$/.test(token) ? token : null)
    })
  })
}

const errMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e))

app.whenReady().then(async () => {
  if (process.platform === 'darwin' && !app.isPackaged) app.dock?.setIcon(icon)
  const userData = app.getPath('userData')
  const db = openDb(path.join(userData, 'index.db'))
  const pricing = (): PricingTable => ({ ...DEFAULT_PRICING, ...(kvGet<PricingTable>(db, 'pricing') ?? {}) })
  const prefs = (): Preferences => withDefaults(kvGet<Preferences>(db, 'preferences'))

  const bgDirs = {
    preset: app.isPackaged
      ? path.join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'backgrounds')
      : path.join(app.getAppPath(), 'resources', 'backgrounds'),
    user: path.join(userData, 'backgrounds')
  }
  const userBackgrounds = new UserBackgrounds(bgDirs.user)
  protocol.handle(BACKGROUND_SCHEME, (req) => {
    const file = resolveBackgroundPath(req.url, bgDirs)
    if (!file || !fs.existsSync(file)) return new Response(null, { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
  const userSounds = new UserSounds(path.join(userData, 'sounds'))
  protocol.handle(SOUND_SCHEME, (req) => {
    const file = resolveSoundPath(req.url, userSounds.dir)
    if (!file || !fs.existsSync(file)) return new Response(null, { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })

  const projects = new ProjectService(db)
  const worktrees = new WorktreeService(db, projects, path.join(userData, 'worktrees'))
  const envFiles = new EnvFiles({
    isRoot: (p) => worktrees.locate(p)?.path === p,
    mainRoot: (root) => {
      const w = worktrees.locate(root)
      return w && !w.isMain ? (worktrees.roots(w.projectId)[0] ?? null) : null
    },
    tracked: async (root, names) => new Set((await git(root, ['ls-files', '--', ...names])).split('\n').filter(Boolean))
  })
  const queries = new Queries(db)

  // ---------- Skills marketplace ----------
  const repoPathOf = (id: string): string | null => projects.list().find((p) => p.id === id)?.repoPath ?? null
  const projectRepo = (id: string | null): string => {
    const repo = id ? repoPathOf(id) : null
    if (!repo || !fs.existsSync(repo)) throw new Error(SKM_ERR.noProject)
    return repo
  }
  const installer = new SkillInstaller({
    claudeHome,
    repoPathOf,
    download: async (url, signal) => {
      const res = await net.fetch(url, { signal })
      if (!res.ok) throw new Error(`HTTP ${res.status} ao baixar ${url}`)
      return readBodyLimited(res)
    },
    trash: (p) => shell.trashItem(p)
  })
  const catalog = new MarketCatalog({
    fetch: (url, init) => net.fetch(url, init),
    cache: { get: (k) => kvGet(db, k), set: (k, v) => kvSet(db, k, v) },
    now: () => Date.now(),
    token: ghAuthToken
  })
  const pluginCli = new PluginCli({ run: runCli })

  const confirmBox = async (message: string, detail: string, confirmLabel: string): Promise<boolean> => {
    const { response } = await dialog.showMessageBox(win!, { type: 'warning', buttons: [confirmLabel, 'Cancelar'], defaultId: 1, cancelId: 1, message, detail })
    return response === 0
  }
  const cliOk = (r: CliResult | { kind: 'cancelled' }): string => {
    if (r.kind === 'ok') return r.message
    if (r.kind === 'failed') throw new Error(r.message)
    if (r.kind === 'confirm') throw new Error(r.message || r.command)
    return ''
  }
  const skillsService = new SkillsService({
    claudeHome,
    worktree: (root) => worktrees.locate(root),
    project: (id) => projects.list().find((p) => p.id === id) ?? null,
    installer,
    catalog,
    confirm: confirmBox,
    readSkills: (root) => readClaudeConfig(claudeHome, claudeJson, root).skills,
    changed: (ev) => send('skills:changed', ev)
  })
  const indexer = new Indexer(db, path.join(claudeHome, 'projects'), pricing)
  indexer.ensureVersion()
  const watcher = new TranscriptWatcher(
    indexer,
    (sessionIds) => {
      send('index:changed', { sessionIds })
      remoteServer.broadcast({ t: 'index', sessionIds })
    },
    (status) => send('index:status', status)
  )

  let viewingSession: string | null = null
  // Chat a notification click asked for while no window existed; the new window takes it.
  let pendingOpen: ChatTarget | null = null
  const bridge = new HookBridge(path.join(userData, 'hook-settings.json'), (ev, status) => {
    // /clear (or a resume that forks) starts a new session inside the same PTY.
    if (ev.ptyId && rebindsTab(ev) && ptys.bindSession(ev.ptyId, ev.sessionId)) {
      send('pty:session', { ptyId: ev.ptyId, sessionId: ev.sessionId, fresh: ev.source === 'clear' })
      remoteTabs()
    }
    send('live:status', status)
    remoteServer.broadcast({ t: 'live', status })
    const announce = attentionOf(ev, status)
    if (!announce) return
    const { kind, body } = announce
    const n = prefs().notifications
    if (!n.onAttention) return
    const wt = worktrees.locate(ev.cwd)
    const item: AttentionItem = {
      id: randomUUID(),
      sessionId: ev.sessionId,
      cwd: ev.cwd,
      kind,
      title: wt ? wt.title : 'Claude',
      body,
      at: status.at,
      read: false
    }
    // Toast, center and app sound are routed by the renderer, which knows the screen.
    send('attention:event', item)
    const hasWindow = !!win && !win.isDestroyed()
    const r = routeAttention(kind, n, { focused: hasWindow && win!.isFocused(), viewing: viewingSession === ev.sessionId, hasWindow })
    if (r.desktop) {
      notify(item.title, item.body, r.desktopSilent, () =>
        openFromNotification(
          { sessionId: item.sessionId, cwd: item.cwd },
          { win: () => win, createWindow: () => createWindow(prefs().theme), send: (t) => send('attention:open', t), setPending: (t) => (pendingOpen = t) }
        )
      )
    }
    if (r.bounce) app.dock?.bounce('informational')
  })
  let bridgeReady = false
  await bridge
    .start()
    .then(() => (bridgeReady = true))
    .catch((e) => console.error('[hooks] bridge failed', e))

  // Headless copy of every terminal, for paired devices (remote access).
  const mirror = new TermMirror()
  const ptys = new PtyService(() => (bridgeReady ? path.join(userData, 'hook-settings.json') : null), {
    data: (ptyId, data) => {
      ptyOutput.push(ptyId, data)
      mirror.write(ptyId, data)
    },
    exit: (ptyId, exitCode, cwd) => {
      ptyOutput.drop(ptyId)
      mirror.drop(ptyId)
      send('pty:exit', { ptyId, exitCode })
      remoteServer.broadcast({ t: 'exit', ptyId })
      remoteTabs()
      // Closing the last terminal of an isolated demand is the cue that its work is done.
      void sweepWorktrees(cwd)
    }
  })

  // Serialized: two terminals closing together must not race on the same `git worktree remove`.
  let sweeping: Promise<void> = Promise.resolve()
  const busyWorktree = (wtPath: string): boolean => ptys.list().some((t) => t.cwd === wtPath || t.cwd.startsWith(wtPath + '/'))
  const sweepWorktrees = (only?: string): Promise<void> =>
    (sweeping = sweeping
      .then(() =>
        worktrees.sweep(busyWorktree, only).then((removed) => {
          for (const [projectId, paths] of removed) send('worktrees:changed', { projectId, removed: paths })
        })
      )
      .then(() => worktrees.sweepMerged(busyWorktree, Date.now()))
      .then((merged) => {
        for (const r of merged) {
          console.log('[worktrees] mergeada removida', r.path)
          send('worktrees:changed', { projectId: r.projectId, removed: [r.path] })
          const item: AttentionItem = {
            id: randomUUID(),
            sessionId: '',
            cwd: r.path,
            kind: 'cleanup',
            title: projects.get(r.projectId).name,
            body: cleanupMessage(r.branch, r.principal),
            at: Date.now(),
            read: false
          }
          cleanupItems.push(item)
        }
      })
      .catch((e) => console.error('[worktrees] sweep failed', e)))
  // Worktrees made outside iaIDE land in main without it knowing; IAIDE_SWEEP_MS shortens the wait for walks.
  const sweepTimer = setInterval(() => void sweepWorktrees(), sweepEveryMs(process.env.IAIDE_SWEEP_MS))

  const pomodoro = new PomodoroService({
    now: () => Date.now(),
    settings: () => prefs().pomodoro,
    load: () => kvGet(db, 'pomodoro'),
    save: (state) => kvSet(db, 'pomodoro', state),
    notify: (title, body, silent) => void notify(title, body, silent),
    broadcast: (state) => send('pomodoro:state', state)
  })

  const taskStore = new TaskStore(db)
  const scheduler = new SchedulerService({
    now: () => Date.now(),
    store: taskStore,
    dirExists: isDir,
    isBusy: (sessionId) => isBusyState(bridge.live.get(sessionId)?.state),
    launch: (task) => {
      const info = ptys.spawn({ cwd: task.cwd, mode: 'new', prompt: task.prompt, skipPermissions: task.skipPermissions, cols: 120, rows: 32 })
      remoteTabs()
      return info
    },
    rename: (sessionId, title) => {
      queries.rename(sessionId, title)
      send('index:changed', { sessionIds: [sessionId] })
    },
    notificationsOn: () => prefs().notifications.enabled,
    notify: (title, target) => {
      notify(title, target?.cwd ?? '', !prefs().notifications.sound, () =>
        target
          ? openFromNotification(target, {
              win: () => win,
              createWindow: () => createWindow(prefs().theme),
              send: (t) => send('attention:open', t),
              setPending: (t) => (pendingOpen = t)
            })
          : undefined
      )
    },
    emit: (taskId, pty, focus) => send('tasks:run', { taskId, pty, focus }),
    changed: () => send('tasks:changed', { taskId: null })
  })

  // Remote access: paired phones and tablets see and drive the chats (src/main/services/remote).
  const devices = new DeviceStore(db)
  const tokens = new PairingTokens()
  const certs = new RemoteCerts({
    load: () => kvGet<StoredCa>(db, 'remote.ca'),
    save: (ca) => kvSet(db, 'remote.ca', ca),
    seal: (plain) => safeStorage.encryptString(plain).toString('base64'),
    unseal: (sealed) => safeStorage.decryptString(Buffer.from(sealed, 'base64')),
    now: () => Date.now(),
    hostname: os.hostname().replace(/\.local$/, '')
  })
  /** A tab reads as its chat's title, as in the sidebar. */
  const tabTitle = (t: PtyInfo): PtyInfo => {
    const title = t.sessionId ? queries.getSession(t.sessionId)?.title : null
    return title ? { ...t, title } : t
  }
  const remoteApi: RemoteApi = {
    state: async () => {
      const list = projects.list()
      const wts = Object.fromEntries(await Promise.all(list.map(async (p) => [p.id, await worktrees.list(p.id)] as const)))
      const theme = themeById(prefs().theme)
      return { ptys: ptys.list().map(tabTitle), live: Object.fromEntries(bridge.live), projects: list, worktrees: wts, theme: { ansi: theme.ansi, ui: theme.ui } }
    },
    timeline: async (id) => queries.timeline(id),
    sessions: async () => queries.listSessions(null, 200),
    open: async (req) => {
      const info = ptys.spawn({ cwd: req.cwd, mode: req.mode, sessionId: req.mode === 'resume' ? req.sessionId : undefined, cols: 120, rows: 32 })
      send('remote:opened', { pty: info })
      remoteTabs()
      return info
    },
    write: (id, data) => ptys.write(id, data)
  }
  const remoteServer = new RemoteServer({
    api: remoteApi,
    devices,
    tokens,
    mirror,
    staticFile: process.env.ELECTRON_RENDERER_URL
      ? staticSource({ devUrl: process.env.ELECTRON_RENDERER_URL, repo: app.getAppPath() })
      : staticSource({ dir: path.join(__dirname, '../renderer') }),
    ca: () => certs.ca(),
    profile: () => mobileconfig(certs.ca().certPem),
    log: (line) => console.log(line),
    changed: () => send('remote:changed', { reason: 'connections' })
  })
  const remoteTabs = (): void => remoteServer.broadcast({ t: 'ptys', ptys: ptys.list().map(tabTitle) })
  const access = new RemoteAccess({
    server: remoteServer,
    certs,
    interfaces: () => os.networkInterfaces(),
    log: (line) => console.log(line),
    changed: () => send('remote:changed', { reason: 'access' })
  })
  const remoteStatus = (): RemoteStatus => {
    const a = access.status()
    const connected = remoteServer.connected()
    const token = a.enabled ? tokens.current() : null
    return {
      enabled: a.enabled,
      error: a.error,
      addresses: a.addresses,
      fingerprint: a.enabled ? certs.ca().fingerprint : null,
      token: token && { value: token.token, expiresAt: token.expiresAt },
      devices: devices.list().map((d) => ({ ...d, connected: connected.has(d.id) }))
    }
  }
  /** On at start when the preference says so; a busy port turns the preference off again. */
  const applyRemote = async (on: boolean): Promise<RemoteStatus> => {
    const st = await access.apply(on)
    if (prefs().remoteAccess !== st.enabled) kvSet(db, 'preferences', { ...prefs(), remoteAccess: st.enabled })
    return remoteStatus()
  }

  await worktrees.refreshAll()
  await sweepWorktrees()

  /**
   * Drop sessions from the index at once (lists update right away), then end their terminals and move
   * the transcripts to the Trash in the background: claude takes ~1 s to exit, and it may still write
   * while it does, so trashing waits for it.
   */
  const trashSessions = (ids: string[]): void => {
    const files = ids.map((id) => queries.sessionFile(id))
    for (const id of ids) indexer.forget(id)
    send('index:changed', { sessionIds: ids })
    void Promise.all(ids.map((id, i) => trashTranscript(id, files[i]).catch(() => undefined)))
  }

  /** Ends the session's terminals, then moves its files to the Trash; throws, after trying each, when a move failed. */
  const trashTranscript = async (id: string, file: string | null): Promise<void> => {
    await ptys.killSession(id)
    let failed: unknown = null
    // The transcript and its sibling folder (subagent transcripts, tool results).
    for (const p of file ? [file, file.replace(/\.jsonl$/, '')] : []) {
      if (fs.existsSync(p))
        await shell.trashItem(p).catch((e) => {
          console.error('[sessions] trash failed', p, e)
          failed = e
        })
    }
    if (failed) throw failed
  }

  const cleanup = new CleanupService({
    projects: () => projects.list(),
    worktrees: (projectId) => worktrees.list(projectId),
    dirty: (wtPath) => worktrees.hasChanges(wtPath),
    isMerged: (projectId, branch) => worktrees.isMerged(projectId, branch),
    protectedBranches: (projectId) => worktrees.protectedBranches(projectId),
    lastGitActivity: (wtPath) => worktrees.lastGitActivity(wtPath),
    removeWithBranch: (projectId, wtPath, branch) => worktrees.removeWithBranch(projectId, wtPath, branch),
    sessionsUnder: (roots) =>
      queries.listSessions(roots, 1_000_000).map((s) => ({ sessionId: s.id, cwd: s.cwd, title: s.title, lastAt: s.lastAt, pinned: s.pinnedAt !== null })),
    // A live terminal bound to its session; the renderer sends the tabs whose process exited.
    openSessions: () => new Set(ptys.list().flatMap((t) => (t.sessionId ? [t.sessionId] : []))),
    busy: busyWorktree,
    // Same steps as `trashSessions`, awaited: drop from the index, end the terminal, trash the files.
    trash: async (id) => {
      const file = queries.sessionFile(id)
      indexer.forget(id)
      await trashTranscript(id, file)
    },
    now: () => Date.now()
  })

  const rootsFor = (f: { projectId?: string; worktreePath?: string }): string[] | null =>
    f.worktreePath ? [f.worktreePath] : f.projectId ? worktrees.roots(f.projectId) : null

  /** The cleanup behind the header's trash and the one at app start; in the sweep's queue, both run `git worktree remove`. */
  const runCleanup = async (days: number, pending: Record<string, Pending>, tabs: string[]): Promise<CleanupResult> => {
    const job = sweeping.then(() => cleanup.run(days, pending, tabs))
    sweeping = job.then(
      () => undefined,
      () => undefined
    )
    const result = await job
    const byProject = new Map<string, string[]>()
    for (const w of result.removed) byProject.set(w.projectId, [...(byProject.get(w.projectId) ?? []), w.path])
    for (const [projectId, removed] of byProject) send('worktrees:changed', { projectId, removed })
    send('index:changed', { sessionIds: [] })
    return result
  }

  const startupCleanup = new StartupCleanup({
    enabled: () => prefs().autoCleanup,
    days: () => prefs().cleanupDays,
    pending: () => pendingSessions(Object.fromEntries(bridge.live), {}),
    run: runCleanup,
    notify: (item) => cleanupItems.push(item),
    now: () => Date.now(),
    logError: (message, e) => console.error(message, e)
  })

  const handlers: { [K in keyof IpcApi]: (...args: Parameters<IpcApi[K]>) => ReturnType<IpcApi[K]> | Promise<ReturnType<IpcApi[K]>> } = {
    'projects:list': () => projects.list(),
    'projects:add': async (dir) => {
      const p = await projects.add(dir)
      await worktrees.list(p.id)
      return p
    },
    'projects:remove': (id) => projects.remove(id),
    'projects:setColor': (id, color) => projects.setColor(id, color),
    'projects:setPinned': (id, pinned) => projects.setPinned(id, pinned),
    'projects:setEmoji': (id, emoji) => projects.setEmoji(id, emoji),
    'projects:setPrincipal': (id, branch) => projects.setPrincipal(id, branch),
    // The path comes from the stored project, never from the renderer.
    'projects:readme': (id) => readProjectReadme(projects.get(id).repoPath),
    'dialog:pickFolder': async (message) => {
      const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory'], message: message ?? 'Escolha um repositório git' })
      return r.canceled ? null : r.filePaths[0]
    },

    'tasks:list': () => taskStore.list(),
    'tasks:save': (draft) => {
      const task = taskStore.save(draft, Date.now())
      scheduler.changed()
      send('tasks:changed', { taskId: task.id })
      return task
    },
    'tasks:delete': async (id) => {
      const task = taskStore.get(id)
      if (!task) return false
      const { response } = await dialog.showMessageBox(win!, {
        type: 'warning',
        buttons: ['Excluir', 'Cancelar'],
        defaultId: 1,
        cancelId: 1,
        message: deleteConfirmMessage(task.name)
      })
      if (response !== 0) return false
      taskStore.remove(id)
      scheduler.changed()
      send('tasks:changed', { taskId: id })
      return true
    },
    'tasks:runNow': (id) => scheduler.runNow(id),
    'tasks:runs': (id) => taskStore.runs(id),
    'tasks:sessions': () => taskStore.sessions(),

    'worktrees:list': (projectId) => worktrees.list(projectId),
    'worktrees:create': (projectId, title, baseRef, isolated) => worktrees.create(projectId, title, baseRef, isolated),
    'worktrees:remove': (p, force) => worktrees.remove(p, force),
    'worktrees:status': (p) => worktrees.status(p),
    'worktrees:refs': (projectId) => worktrees.refs(projectId),
    'worktrees:principal': (projectId) => worktrees.principal(projectId),
    'worktrees:branches': (projectId) => worktrees.branches(projectId),
    'worktrees:checkoutPrincipal': (projectId) => worktrees.checkoutPrincipal(projectId),
    'worktrees:root': (projectId) => worktrees.worktreesRoot(projects.get(projectId)),
    'worktrees:mainBranch': (projectId) => worktrees.mainBranchPath(projectId),

    'shell:open': async (p, appName) => {
      if (appName === 'finder') await shell.openPath(p)
      else execFile('open', ['-a', appName === 'vscode' ? 'Visual Studio Code' : 'Cursor', p])
    },
    'menu:popup': (items) =>
      popupMenu(items, (template, onClose) => Menu.buildFromTemplate(template).popup({ window: win ?? undefined, callback: onClose })),
    'clipboard:read': () => clipboard.readText(),
    'clipboard:write': (text) => clipboard.writeText(text),
    'dialog:confirm': async (message, detail, confirmLabel) => {
      const { response } = await dialog.showMessageBox(win!, { type: 'warning', buttons: [confirmLabel, 'Cancelar'], defaultId: 1, cancelId: 1, message, detail })
      return response === 0
    },
    'shell:openUrl': (url) => {
      if (isExternalUrl(url)) shell.openExternal(url)
    },

    'pty:spawn': (req) => {
      const info = ptys.spawn(req)
      remoteTabs()
      return info
    },
    'pty:write': (id, data) => ptys.write(id, data),
    'pty:resize': (id, c, r) => {
      ptys.resize(id, c, r)
      mirror.resize(id, c, r)
    },
    'pty:kill': (id) => ptys.kill(id),
    'pty:list': () => ptys.list(),
    'pty:takeHeld': () => ptyOutput.take(),

    'sessions:list': (f) => queries.listSessions(rootsFor(f), f.limit, f.pinnedFirst, f.sidebar),
    'sessions:get': (id) => queries.getSession(id),
    'sessions:timeline': (id, agentId) => queries.timeline(id, agentId),
    'sessions:subagents': (id) => queries.subagents(id),
    'sessions:itemText': (id, uuid, agentId) => queries.itemText(id, uuid, agentId),
    'sessions:pin': (id, pinned) => {
      queries.setPinned(id, pinned)
      send('index:changed', { sessionIds: [id] })
    },
    'sessions:rename': (id, title) => {
      queries.rename(id, title)
      send('index:changed', { sessionIds: [id] })
    },
    'sessions:delete': async (id) => {
      const title = queries.getSession(id)?.title ?? 'Nova conversa'
      const { response } = await dialog.showMessageBox(win!, {
        type: 'warning',
        buttons: ['Mover para a Lixeira', 'Cancelar'],
        defaultId: 1,
        cancelId: 1,
        message: `Apagar a conversa “${title}”?`,
        detail: 'O terminal dela é encerrado e o transcript vai para a Lixeira (dá para restaurar de lá).'
      })
      if (response !== 0) return false
      trashSessions([id])
      return true
    },
    'sessions:deleteAll': async (wtPath) => {
      const ids = queries.sessionIdsUnder([wtPath])
      if (!ids.length) return []
      const { response } = await dialog.showMessageBox(win!, {
        type: 'warning',
        buttons: ['Mover para a Lixeira', 'Cancelar'],
        defaultId: 1,
        cancelId: 1,
        message: `Apagar todas as ${ids.length} conversa(s) de “${worktrees.locate(wtPath)?.title ?? path.basename(wtPath)}”?`,
        detail: 'Os terminais delas são encerrados e os transcripts vão para a Lixeira (dá para restaurar de lá). A pasta e a branch não são tocadas.'
      })
      if (response !== 0) return []
      trashSessions(ids)
      return ids
    },
    'sessions:reveal': (id) => {
      const file = queries.sessionFile(id)
      if (file && fs.existsSync(file)) shell.showItemInFolder(file)
    },

    'cleanup:preview': (days, pending, tabs) => cleanup.preview(days, pending, tabs),
    'cleanup:run': (days, pending, tabs) => runCleanup(days, pending, tabs),

    'usage:query': (q: UsageQuery) =>
      queries.usage(q.groupBy, rootsFor(q), q.sinceMs, (cwd) => {
        const wt = worktrees.locate(cwd)
        if (q.groupBy === 'worktree') return wt ? { key: wt.path, label: wt.title } : { key: cwd, label: path.basename(cwd) || cwd }
        if (wt) {
          const p = projects.list().find((x) => x.id === wt.projectId)
          return { key: wt.projectId, label: p?.name ?? wt.projectId }
        }
        return { key: `cwd:${cwd}`, label: `${path.basename(cwd) || cwd} (fora dos projetos)` }
      }),

    'decisions:list': (f) => queries.decisions(rootsFor(f), f.sessionId),
    'decisions:pin': (sid, uuid, title, body) => queries.pin(sid, uuid, title, body),
    'decisions:unpin': (id) => queries.unpin(id),

    'config:get': (cwd) => readClaudeConfig(claudeHome, claudeJson, cwd),
    'config:mcpHealth': (cwd) => loginShell(cwd ?? os.homedir(), 'claude mcp list'),

    'env:list': (root) => envFiles.list(root),
    'env:read': (root, name) => envFiles.read(root, name),
    'env:write': (root, name, text, expectedMtimeMs) => envFiles.write(root, name, text, expectedMtimeMs),
    'env:copyable': (root) => envFiles.copyable(root),
    'env:copyFromMain': (root, name) => envFiles.copyFromMain(root, name),

    'pricing:get': () => pricing(),
    'pricing:set': (table) => {
      kvSet(db, 'pricing', table)
      indexer.repriceAll()
      send('index:changed', { sessionIds: [] })
    },
    'pricing:update': async () => {
      const res = await net.fetch(PRICES_URL)
      if (!res.ok) throw new Error(`Falha ao baixar preços (HTTP ${res.status})`)
      const fresh = parseLitellmPrices((await res.json()) as Record<string, unknown>)
      if (Object.keys(fresh).length === 0) throw new Error('A lista de preços veio sem modelos Claude.')
      const current = pricing()
      const added = Object.keys(fresh).filter((m) => !current[m])
      const changed = Object.keys(fresh).filter((m) => current[m] && !samePrice(current[m], fresh[m]))
      const table = { ...current, ...fresh }
      kvSet(db, 'pricing', table)
      indexer.repriceAll()
      send('index:changed', { sessionIds: [] })
      return { table, added, changed }
    },

    'preferences:get': () => {
      const p = prefs()
      return { ...p, background: sanitizeBackground(p.background, (name) => userBackgrounds.exists(name)) }
    },
    'preferences:set': (p) => {
      // Only `remote:setEnabled` changes remote access: a window's older copy must not undo it.
      kvSet(db, 'preferences', prefsToStore(p, prefs()))
      applyNativeTheme(p.theme)
      pomodoro.settingsChanged()
    },
    'notifications:test': () => notify('IAide', 'As notificações estão funcionando 🎉', !prefs().notifications.sound),
    'attention:badge': (count) => {
      app.setBadgeCount(prefs().notifications.dockBadge ? count : 0)
    },
    'attention:viewing': (sessionId) => {
      viewingSession = sessionId
    },
    'attention:takePending': () => {
      const t = pendingOpen
      pendingOpen = null
      return t
    },
    'attention:takeHeld': () => cleanupItems.take(),

    'sounds:list': () => userSounds.list(),
    'sounds:import': async () => {
      const r = await dialog.showOpenDialog(win!, {
        properties: ['openFile'],
        message: 'Escolha um som',
        filters: [{ name: 'Sons', extensions: SOUND_EXTENSIONS }]
      })
      return r.canceled ? null : userSounds.importFile(r.filePaths[0])
    },
    'sounds:remove': (name) => userSounds.remove(name),

    'background:pickFile': async () => {
      const r = await dialog.showOpenDialog(win!, {
        properties: ['openFile'],
        message: 'Escolha uma imagem de fundo',
        filters: [{ name: 'Imagens', extensions: IMAGE_EXTENSIONS }]
      })
      return r.canceled ? null : userBackgrounds.importFile(r.filePaths[0])
    },
    'background:fromUrl': async (url) => {
      const { bytes, ext } = await downloadImage(url, (u, init) => net.fetch(u, init))
      return userBackgrounds.save(bytes, ext)
    },

    'pomodoro:get': () => pomodoro.state,
    'pomodoro:command': (cmd) => pomodoro.command(cmd),

    'index:status': () => watcher.status,
    'index:rebuild': () => {
      indexer.resetAll()
      void watcher.backfill()
    },

    'live:list': () => [...bridge.live.values()],
    'remote:status': () => remoteStatus(),
    'remote:setEnabled': (on) => applyRemote(on),
    'remote:revoke': (id) => {
      remoteServer.revoke(id)
      send('remote:changed', { reason: 'devices' })
    },

    'market:list': async (source, opts) => {
      if (source === 'plugins') return { items: (await pluginCli.available()).items, errors: [] }
      return catalog.list(source, { query: opts?.query, force: opts?.force === true, repos: prefs().skillRepos })
    },
    'market:skillMd': (item) => catalog.skillMd(item),
    'market:install': (item, scope) => skillsService.install(item, scope),
    'market:status': async (projectId, withPlugins) => {
      const global = [...installer.installedNames(installer.skillsDirFor({ kind: 'global' }))]
      let project: string[] = []
      let projectRealPath: string | null = null
      if (projectId) {
        try {
          project = [...installer.installedNames(installer.skillsDirFor({ kind: 'project', projectId }))]
          projectRealPath = fs.realpathSync(projectRepo(projectId))
        } catch {
          /* project gone: nothing installed there */
        }
      }
      let plugins = null
      let pluginsError: string | null = null
      if (withPlugins) plugins = await pluginCli.installed().catch((e) => ((pluginsError = errMessage(e)), null))
      return { global, project, projectRealPath, plugins, pluginsError }
    },
    'plugins:install': async (pluginId, scope) => {
      const cwd = scope.kind === 'project' ? projectRepo(scope.projectId) : null
      const r = await pluginCli.installConfirmed(pluginId, scope.kind === 'project' ? 'project' : 'user', cwd, (command) =>
        confirmBox('Este plugin declara um comando para executar', command, 'Confirmar')
      )
      if (r.kind === 'cancelled') return null
      const message = cliOk(r)
      send('skills:changed', { scope: scope.kind, root: cwd ?? claudeHome })
      return message
    },
    'plugins:update': async (pluginId, scope, projectId) => {
      const cwd = scope === 'user' ? null : projectRepo(projectId)
      const message = cliOk(await pluginCli.update(pluginId, scope, cwd))
      send('skills:changed', { scope: cwd ? 'project' : 'global', root: cwd ?? claudeHome })
      return message
    },
    'plugins:uninstall': async (pluginId, scope, projectId) => {
      const cwd = scope === 'user' ? null : projectRepo(projectId)
      if (!(await confirmBox(`Desinstalar ${pluginId}?`, `Roda claude plugin uninstall ${pluginId} --scope ${scope}.`, 'Desinstalar'))) return null
      const message = cliOk(await pluginCli.uninstall(pluginId, scope, cwd))
      send('skills:changed', { scope: cwd ? 'project' : 'global', root: cwd ?? claudeHome })
      return message
    },
    'plugins:addMarketplace': async (source) => cliOk(await pluginCli.addMarketplace(String(source ?? '').trim())),
    'skills:list': (root) => skillsService.list(root),
    'skills:read': (root, scope, name) => skillsService.read(root, scope, name),
    'skills:remove': (root, scope, name) => skillsService.remove(root, scope, name),
    'skills:updates': (root) => skillsService.updates(root),
    'skills:update': (root, scope, name) => skillsService.update(root, scope, name)
  }

  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel, async (_e, ...args: unknown[]) => (fn as (...a: unknown[]) => unknown)(...args))
  }

  applyNativeTheme(prefs().theme)
  createWindow(prefs().theme)
  void startThenClean(() => watcher.start(), startupCleanup)
  // After the window exists: what came due while the app was closed runs once now.
  scheduler.start()
  if (prefs().remoteAccess) applyRemote(true).catch((e) => console.error('[remote] start failed', e))
  if (process.env.IAIDE_DRIVER && win) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require(process.env.IAIDE_DRIVER)({ win, app })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(prefs().theme)
  })
  app.on('before-quit', () => {
    clearInterval(sweepTimer)
    ptys.killAll()
    pomodoro.dispose()
    scheduler.dispose()
    watcher.stop()
    bridge.stop()
    void access.apply(false)
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
