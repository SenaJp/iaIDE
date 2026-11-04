import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, Menu, Notification, app, clipboard, dialog, ipcMain, nativeTheme, net, protocol, shell } from 'electron'
import { BACKGROUND_SCHEME, IMAGE_EXTENSIONS, sanitizeBackground } from '@shared/backgrounds'
import { DEFAULT_PRICING, PRICES_URL, parseLitellmPrices, samePrice } from '@shared/pricing'
import { withDefaults } from '@shared/preferences'
import { themeById } from '@shared/themes'
import type { IpcApi, IpcEventName, IpcEvents, Preferences, PricingTable, UsageQuery } from '@shared/types'
import { kvGet, kvSet, openDb } from './db'
import { UserBackgrounds, downloadImage, resolveBackgroundPath } from './services/backgrounds'
import { readClaudeConfig } from './services/claudeConfig'
import { EnvFiles } from './services/envFiles'
import { popupMenu } from './services/menu'
import { ProjectService, WorktreeService, git } from './services/git'
import { HookBridge } from './services/hookBridge'
import { PomodoroService } from './services/pomodoro'
import { PtyService, cleanEnv } from './services/pty'
import { Queries } from './services/queries'
import { Indexer } from './services/transcripts/indexer'
import { TranscriptWatcher } from './services/transcripts/watcher'
import icon from '../../resources/icon.png?asset'

const claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')
const claudeJson = process.env.CLAUDE_CONFIG_DIR ? path.join(claudeHome, '.claude.json') : path.join(os.homedir(), '.claude.json')

let win: BrowserWindow | null = null

// Dev/test hooks: isolated profile and an optional automation driver (used for screenshots / e2e).
// The profile folder keeps its original name so renaming the product never orphans existing data.
app.setPath('userData', process.env.IAIDE_USER_DATA || path.join(app.getPath('appData'), 'iaIDE'))

// Background images reach the renderer only through this scheme, so the CSP never has to allow file: or remote hosts.
protocol.registerSchemesAsPrivileged([{ scheme: BACKGROUND_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }])

function send<E extends IpcEventName>(event: E, payload: IpcEvents[E]): void {
  if (win && !win.isDestroyed()) win.webContents.send(event, payload)
}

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
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))
}

function notify(title: string, body: string, silent: boolean): boolean {
  if (!Notification.isSupported()) return false
  new Notification({
    title,
    body,
    silent,
    // macOS always uses the bundle icon; there `icon` would only add a duplicate thumbnail.
    ...(process.platform === 'darwin' ? {} : { icon })
  }).show()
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
  const indexer = new Indexer(db, path.join(claudeHome, 'projects'), pricing)
  indexer.ensureVersion()
  const watcher = new TranscriptWatcher(
    indexer,
    (sessionIds) => send('index:changed', { sessionIds }),
    (status) => send('index:status', status)
  )

  const bridge = new HookBridge(path.join(userData, 'hook-settings.json'), (ev, status) => {
    // /clear (or a resume that forks) starts a new session inside the same PTY.
    if (ev.ptyId && ptys.bindSession(ev.ptyId, ev.sessionId)) {
      send('pty:session', { ptyId: ev.ptyId, sessionId: ev.sessionId, fresh: ev.source === 'clear' })
    }
    send('live:status', status)
    const n = prefs().notifications
    const wanted = (ev.event === 'Notification' && n.onAttention) || (ev.event === 'Stop' && n.onStop)
    if (n.enabled && wanted && (n.whenFocused || !win?.isFocused())) {
      const wt = worktrees.locate(ev.cwd)
      notify(
        wt ? `${wt.title}` : 'Claude',
        ev.event === 'Stop' ? 'Claude terminou o turno' : (ev.message ?? 'Claude aguarda você'),
        !n.sound || ev.event === 'Stop'
      )
    }
  })
  let bridgeReady = false
  await bridge
    .start()
    .then(() => (bridgeReady = true))
    .catch((e) => console.error('[hooks] bridge failed', e))

  const ptys = new PtyService(() => (bridgeReady ? path.join(userData, 'hook-settings.json') : null), {
    data: (ptyId, data) => send('pty:data', { ptyId, data }),
    exit: (ptyId, exitCode, cwd) => {
      send('pty:exit', { ptyId, exitCode })
      // Closing the last terminal of an isolated demand is the cue that its work is done.
      void sweepWorktrees(cwd)
    }
  })

  // Serialized: two terminals closing together must not race on the same `git worktree remove`.
  let sweeping: Promise<void> = Promise.resolve()
  const sweepWorktrees = (only?: string): Promise<void> =>
    (sweeping = sweeping.then(() =>
      worktrees
        .sweep((wtPath) => ptys.list().some((t) => t.cwd === wtPath || t.cwd.startsWith(wtPath + '/')), only)
        .then((removed) => {
          for (const [projectId, paths] of removed) send('worktrees:changed', { projectId, removed: paths })
        })
        .catch((e) => console.error('[worktrees] sweep failed', e))
    ))

  const pomodoro = new PomodoroService({
    now: () => Date.now(),
    settings: () => prefs().pomodoro,
    load: () => kvGet(db, 'pomodoro'),
    save: (state) => kvSet(db, 'pomodoro', state),
    notify: (title, body, silent) => void notify(title, body, silent),
    broadcast: (state) => send('pomodoro:state', state)
  })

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
    void Promise.all(
      ids.map(async (id, i) => {
        await ptys.killSession(id)
        const file = files[i]
        // The transcript and its sibling folder (subagent transcripts, tool results).
        for (const p of file ? [file, file.replace(/\.jsonl$/, '')] : []) {
          if (fs.existsSync(p)) await shell.trashItem(p).catch((e) => console.error('[sessions] trash failed', p, e))
        }
      })
    )
  }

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
    'projects:setColor': (id, color) => projects.setColor(id, color),
    'dialog:pickFolder': async () => {
      const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory'], message: 'Escolha um repositório git' })
      return r.canceled ? null : r.filePaths[0]
    },

    'worktrees:list': (projectId) => worktrees.list(projectId),
    'worktrees:create': (projectId, title, baseRef, isolated) => worktrees.create(projectId, title, baseRef, isolated),
    'worktrees:remove': (p, force) => worktrees.remove(p, force),
    'worktrees:status': (p) => worktrees.status(p),
    'worktrees:refs': (projectId) => worktrees.refs(projectId),
    'worktrees:root': (projectId) => worktrees.worktreesRoot(projects.get(projectId)),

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
      if (/^https?:\/\//.test(url)) shell.openExternal(url)
    },

    'pty:spawn': (req) => ptys.spawn(req),
    'pty:write': (id, data) => ptys.write(id, data),
    'pty:resize': (id, c, r) => ptys.resize(id, c, r),
    'pty:kill': (id) => ptys.kill(id),
    'pty:list': () => ptys.list(),

    'sessions:list': (f) => queries.listSessions(rootsFor(f), f.limit, f.pinnedFirst),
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
      kvSet(db, 'preferences', p)
      applyNativeTheme(p.theme)
      pomodoro.settingsChanged()
    },
    'notifications:test': () => notify('IAide', 'As notificações estão funcionando 🎉', !prefs().notifications.sound),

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

    'live:list': () => [...bridge.live.values()]
  }

  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel, async (_e, ...args: unknown[]) => (fn as (...a: unknown[]) => unknown)(...args))
  }

  applyNativeTheme(prefs().theme)
  createWindow(prefs().theme)
  void watcher.start()
  if (process.env.IAIDE_DRIVER && win) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require(process.env.IAIDE_DRIVER)({ win, app })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(prefs().theme)
  })
  app.on('before-quit', () => {
    ptys.killAll()
    pomodoro.dispose()
    watcher.stop()
    bridge.stop()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
