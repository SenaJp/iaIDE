import { type ReactNode, useEffect } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { themeById } from '@shared/themes'
import { Empty } from './components/ui'
import { ConfigView } from './features/config/ConfigPanel'
import { MarketplaceView } from './features/marketplace/MarketplaceView'
import { Toasts } from './features/notifications/Toasts'
import { openAttentionChat, useAttention } from './features/notifications/useAttention'
import { Overview } from './features/overview/Overview'
import { PreferencesView } from './features/settings/PreferencesView'
import { PricingView } from './features/settings/PricingView'
import { Sidebar, reloadProjects } from './features/sidebar/Sidebar'
import { closeTerminals } from './features/terminal/actions'
import { clearScrollback, setTerminalTheme, startPtyStream } from './features/terminal/registry'
import { WorktreeView } from './features/worktree/WorktreeView'
import { api, call } from './lib/api'
import { applyBackground } from './lib/background'
import { applyTheme } from './lib/theme'
import { findWorktree, useStore } from './store'

export function App(): ReactNode {
  const view = useStore((s) => s.view)
  const worktrees = useStore((s) => s.worktrees)
  useAttention()

  useEffect(() => {
    const s = useStore.getState()
    void reloadProjects()
    call('preferences:get').then((p) => {
      useStore.getState().setPrefs(p)
      applyTheme(themeById(p.theme))
      applyBackground(p.background, p.theme)
      setTerminalTheme(p.theme)
    })
    call('live:list').then((list) => list.forEach((l) => useStore.getState().setLive(l)))
    // Re-adopt PTYs that survived a renderer reload.
    call('pty:list')
      .then((list) => list.forEach((t) => useStore.getState().addTerminal(t)))
      // A notification clicked while the window was closed opens its chat once the tabs are known.
      .then(() => call('attention:takePending'))
      .then((t) => t && openAttentionChat(t.sessionId, t.cwd))
    const offStream = startPtyStream((ptyId, code) => s.markExited(ptyId, code))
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
      if (st.view.kind === 'worktree' && inside(st.view.path)) st.setView({ kind: 'overview' })
      void reloadProjects()
    })
    const onFocus = (): void => void reloadProjects()
    window.addEventListener('focus', onFocus)
    return () => {
      offStream()
      offLive()
      offSession()
      offWorktrees()
      window.removeEventListener('focus', onFocus)
    }
  }, [])

  let main: ReactNode
  if (view.kind === 'worktree') {
    const wt = findWorktree(worktrees, view.path)
    main = wt ? <WorktreeView key={wt.path} wt={wt} /> : <Empty title="Worktree não encontrada">Ela pode ter sido removida fora do IAide.</Empty>
  } else if (view.kind === 'config') main = <ConfigView />
  else if (view.kind === 'settings') main = <PricingView />
  else if (view.kind === 'preferences') main = <PreferencesView />
  else if (view.kind === 'marketplace') main = <MarketplaceView key={view.worktreePath ?? view.projectId ?? ''} projectId={view.projectId} worktreePath={view.worktreePath} />
  else main = <Overview />

  return (
    <>
      <div className="bg-layer" aria-hidden />
      <Group orientation="horizontal" className="relative z-[1] h-full">
        <Panel defaultSize={264} minSize={210} maxSize={420}>
          <Sidebar />
        </Panel>
        <Separator className="w-px bg-line hover:bg-focus" />
        <Panel minSize={600}>
          <main className="relative h-full min-w-0 bg-ground">
            {main}
            <Toasts />
          </main>
        </Panel>
      </Group>
    </>
  )
}
