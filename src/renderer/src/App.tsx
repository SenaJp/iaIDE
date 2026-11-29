import { type ReactNode, useEffect } from 'react'
import { PanelLeftOpen } from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { viewAfterProjectRemoved, viewAfterRemoval } from '@shared/projectView'
import { isCollapseAllKey, isToggleSidebarKey, sidebarLayout } from '@shared/shortcuts'
import { themeById } from '@shared/themes'
import { Empty, IconButton } from './components/ui'
import { CleanupDialog } from './features/cleanup/CleanupDialog'
import { ConfigView } from './features/config/ConfigPanel'
import { MarketplaceView } from './features/marketplace/MarketplaceView'
import { Toasts } from './features/notifications/Toasts'
import { openAttentionChat, receiveAttention, useAttention } from './features/notifications/useAttention'
import { Overview } from './features/overview/Overview'
import { ProjectView } from './features/project/ProjectView'
import { PreferencesView, toggleSidebar } from './features/settings/PreferencesView'
import { PricingView } from './features/settings/PricingView'
import { Sidebar, reloadProjects, toggleAllCollapsed } from './features/sidebar/Sidebar'
import { closeTerminals } from './features/terminal/actions'
import { reloadTasks, startTaskStream } from './features/tasks/actions'
import { TaskView } from './features/tasks/TaskView'
import { clearScrollback, setTerminalTheme, startPtyStream, writeHeld } from './features/terminal/registry'
import { WorktreeView } from './features/worktree/WorktreeView'
import { api, call } from './lib/api'
import { applyBackground } from './lib/background'
import { applyTheme } from './lib/theme'
import { findWorktree, useStore } from './store'

export function App(): ReactNode {
  const view = useStore((s) => s.view)
  const worktrees = useStore((s) => s.worktrees)
  const layout = sidebarLayout(useStore((s) => s.prefs.showSidebar))
  const cleanupOpen = useStore((s) => s.cleanupOpen)
  const projectIds = useStore((s) => s.projects.map((p) => p.id).join('\n'))
  useAttention()

  // A project removed while its view is on screen: back to the overview.
  useEffect(() => {
    const st = useStore.getState()
    const next = viewAfterProjectRemoved(st.view, projectIds ? projectIds.split('\n') : [])
    if (next !== st.view) st.setView(next)
  }, [projectIds])

  useEffect(() => {
    const s = useStore.getState()
    void reloadProjects()
    call('preferences:get')
      .then((p) => {
        useStore.getState().setPrefs(p)
        applyTheme(themeById(p.theme))
        applyBackground(p.background, p.theme)
        setTerminalTheme(p.theme)
      })
      // Cleanup items from before this window listened, routed with the user's preferences now loaded.
      .then(() => call('attention:takeHeld'))
      .then((items) => items.forEach(receiveAttention))
    call('live:list').then((list) => list.forEach((l) => useStore.getState().setLive(l)))
    // Output made while no window listened first, then re-adopt PTYs that survived a reload or ran with the window closed.
    call('pty:takeHeld')
      .then(writeHeld)
      .then(() => call('pty:list'))
      .then((list) => list.forEach((t) => useStore.getState().addTerminal(t)))
      // A task run's chat opens on its task screen: the tasks must be known before a pending chat opens.
      .then(reloadTasks)
      // A notification clicked while the window was closed opens its chat once the tabs are known.
      .then(() => call('attention:takePending'))
      .then((t) => t && openAttentionChat(t.sessionId, t.cwd))
    const offStream = startPtyStream((ptyId, code) => s.markExited(ptyId, code))
    const offTasks = startTaskStream()
    const offLive = api.on('live:status', (l) => useStore.getState().setLive(l))
    const offSession = api.on('pty:session', ({ ptyId, sessionId, fresh }) => {
      // After /clear the tab becomes a new chat: previous conversation stays resumable from the sidebar.
      if (fresh) clearScrollback(ptyId)
      useStore.getState().rebindTerminal(ptyId, sessionId, fresh)
    })
    // An isolated demand was finished and its folder cleaned up by main.
    const offWorktrees = api.on('worktrees:changed', ({ removed }) => {
      const st = useStore.getState()
      const inside = (p: string): boolean => removed.some((r) => p === r || p.startsWith(r + '/'))
      closeTerminals(st.terminals.filter((t) => inside(t.cwd)).map((t) => t.ptyId))
      // The removed worktree's project view takes its place (the store still lists it until the reload).
      const next = viewAfterRemoval(st.view, removed, st.worktrees)
      if (next !== st.view) st.setView(next)
      void reloadProjects()
    })
    const onFocus = (): void => void reloadProjects()
    window.addEventListener('focus', onFocus)
    // Capture phase: the terminal must not swallow ⌘B or ⌘⇧E before it reaches the window.
    const onKey = (e: KeyboardEvent): void => {
      if (isToggleSidebarKey(e, window.iaide.platform)) {
        e.preventDefault()
        void toggleSidebar()
      } else if (isCollapseAllKey(e, window.iaide.platform)) {
        e.preventDefault()
        void toggleAllCollapsed()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      offStream()
      offTasks()
      offLive()
      offSession()
      offWorktrees()
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])

  let main: ReactNode
  if (view.kind === 'worktree') {
    const wt = findWorktree(worktrees, view.path)
    main = wt ? <WorktreeView key={wt.path} wt={wt} /> : <Empty title="Worktree não encontrada">Ela pode ter sido removida fora do IAide.</Empty>
  } else if (view.kind === 'project') main = <ProjectView key={view.id} id={view.id} />
  else if (view.kind === 'config') main = <ConfigView />
  else if (view.kind === 'settings') main = <PricingView />
  else if (view.kind === 'preferences') main = <PreferencesView />
  else if (view.kind === 'task') main = <TaskView key={view.id} id={view.id} />
  else if (view.kind === 'marketplace') main = <MarketplaceView key={view.worktreePath ?? view.projectId ?? ''} projectId={view.projectId} worktreePath={view.worktreePath} />
  else main = <Overview />

  return (
    <>
      <div className="bg-layer" aria-hidden />
      <Group orientation="horizontal" className="relative z-[1] h-full" data-sidebar={layout.dataSidebar}>
        {layout.sidebar && (
          <>
            <Panel id="sidebar" defaultSize={264} minSize={210} maxSize={420}>
              <Sidebar />
            </Panel>
            <Separator className="w-px bg-line hover:bg-focus" />
          </>
        )}
        <Panel id="main" minSize={600}>
          <main className="relative h-full min-w-0 bg-ground">
            {main}
            {layout.showButton && (
              // Just right of the macOS traffic lights; headers leave room for it (`.header-inset`).
              <IconButton label="Mostrar barra lateral" className="no-drag absolute top-[9px] left-[78px] z-10" onClick={() => void toggleSidebar()}>
                <PanelLeftOpen size={14} />
              </IconButton>
            )}
            <Toasts />
            {cleanupOpen && <CleanupDialog onClose={() => useStore.getState().setCleanupOpen(false)} />}
          </main>
        </Panel>
      </Group>
    </>
  )
}
