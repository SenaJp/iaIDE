import { execFile } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { BrowserWindow, Notification, app, dialog, ipcMain, shell } from 'electron'
import { DEFAULT_PRICING } from '@shared/pricing'
import type { IpcApi, IpcEventName, IpcEvents, PricingTable, UsageQuery } from '@shared/types'
import { kvGet, kvSet, openDb } from './db'
import { readClaudeConfig } from './services/claudeConfig'
import { ProjectService, WorktreeService } from './services/git'
import { HookBridge } from './services/hookBridge'
import { PtyService, cleanEnv } from './services/pty'
import { Queries } from './services/queries'
import { Indexer } from './services/transcripts/indexer'
import { TranscriptWatcher } from './services/transcripts/watcher'

const claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')
const claudeJson = process.env.CLAUDE_CONFIG_DIR ? path.join(claudeHome, '.claude.json') : path.join(os.homedir(), '.claude.json')

let win: BrowserWindow | null = null

// Dev/test hooks: isolated profile and an optional automation driver (used for screenshots / e2e).
if (process.env.IAIDE_USER_DATA) app.setPath('userData', process.env.IAIDE_USER_DATA)

function send<E extends IpcEventName>(event: E, payload: IpcEvents[E]): void {
  if (win && !win.isDestroyed()) win.webContents.send(event, payload)
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    backgroundColor: '#0d0e10',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.once('ready-to-show', () => win?.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))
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

app.whenReady().then(async () => {
  const userData = app.getPath('userData')
  const db = openDb(path.join(userData, 'index.db'))
  const pricing = (): PricingTable => ({ ...DEFAULT_PRICING, ...(kvGet<PricingTable>(db, 'pricing') ?? {}) })

  const projects = new ProjectService(db)
  const worktrees = new WorktreeService(db, projects)
  const queries = new Queries(db)
  const indexer = new Indexer(db, path.join(claudeHome, 'projects'), pricing)
  const watcher = new TranscriptWatcher(
    indexer,
    (sessionIds) => send('index:changed', { sessionIds }),
    (status) => send('index:status', status)
  )

  const bridge = new HookBridge(path.join(userData, 'hook-settings.json'), (ev, status) => {
    if (ev.ptyId) ptys.bindSession(ev.ptyId, ev.sessionId)
    send('live:status', status)
    const focused = win?.isFocused() ?? false
    if (!focused && (ev.event === 'Notification' || ev.event === 'Stop') && Notification.isSupported()) {
      const wt = worktrees.locate(ev.cwd)
      new Notification({
        title: wt ? `${wt.title}` : 'Claude',
        body: ev.event === 'Stop' ? 'Claude terminou o turno' : (ev.message ?? 'Claude aguarda você'),
        silent: ev.event === 'Stop'
      }).show()
    }
  })
  let bridgeReady = false
  await bridge
    .start()
    .then(() => (bridgeReady = true))
    .catch((e) => console.error('[hooks] bridge failed', e))

  const ptys = new PtyService(() => (bridgeReady ? path.join(userData, 'hook-settings.json') : null), {
    data: (ptyId, data) => send('pty:data', { ptyId, data }),
    exit: (ptyId, exitCode) => send('pty:exit', { ptyId, exitCode })
  })

  await worktrees.refreshAll()

  const rootsFor = (f: { projectId?: string; worktreePath?: string }): string[] | null =>
    f.worktreePath ? [f.worktreePath] : f.projectId ? worktrees.roots(f.projectId) : null

  const handlers: { [K in keyof IpcApi]: (...args: Parameters<IpcApi[K]>) => ReturnType<IpcApi[K]> | Promise<ReturnType<IpcApi[K]>> } = {
    'projects:list': () => projects.list(),
    'projects:add': async (dir) => {
      const p = await projects.add(dir)
      await worktrees.list(p.id)
      return p
    },
    'projects:remove': (id) => projects.remove(id),
    'dialog:pickFolder': async () => {
      const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory'], message: 'Escolha um repositório git' })
      return r.canceled ? null : r.filePaths[0]
    },

    'worktrees:list': (projectId) => worktrees.list(projectId),
    'worktrees:create': (projectId, title, baseRef) => worktrees.create(projectId, title, baseRef),
    'worktrees:remove': (p, force) => worktrees.remove(p, force),
    'worktrees:status': (p) => worktrees.status(p),
    'worktrees:refs': (projectId) => worktrees.refs(projectId),

    'shell:open': async (p, appName) => {
      if (appName === 'finder') await shell.openPath(p)
      else execFile('open', ['-a', appName === 'vscode' ? 'Visual Studio Code' : 'Cursor', p])
    },
    'shell:openUrl': (url) => {
      if (/^https?:\/\//.test(url)) shell.openExternal(url)
    },

    'pty:spawn': (req) => ptys.spawn(req),
    'pty:write': (id, data) => ptys.write(id, data),
    'pty:resize': (id, c, r) => ptys.resize(id, c, r),
    'pty:kill': (id) => ptys.kill(id),
    'pty:list': () => ptys.list(),

    'sessions:list': (f) => queries.listSessions(rootsFor(f), f.limit),
    'sessions:get': (id) => queries.getSession(id),
    'sessions:timeline': (id, agentId) => queries.timeline(id, agentId),
    'sessions:subagents': (id) => queries.subagents(id),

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

    'pricing:get': () => pricing(),
    'pricing:set': (table) => {
      kvSet(db, 'pricing', table)
      indexer.repriceAll()
      send('index:changed', { sessionIds: [] })
    },

    'index:status': () => watcher.status,
    'index:rebuild': () => {
      indexer.resetAll()
      void watcher.backfill()
    },

    'live:list': () => [...bridge.live.values()]
  }

  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel, async (_e, ...args: unknown[]) => (fn as (...a: unknown[]) => unknown)(...args))
  }

  createWindow()
  void watcher.start()
  if (process.env.IAIDE_DRIVER && win) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require(process.env.IAIDE_DRIVER)({ win, app })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
  app.on('before-quit', () => {
    ptys.killAll()
    watcher.stop()
    bridge.stop()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
