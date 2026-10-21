import { type ReactNode, useEffect } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { Empty } from './components/ui'
import { ConfigView } from './features/config/ConfigPanel'
import { Overview } from './features/overview/Overview'
import { PricingView } from './features/settings/PricingView'
import { Sidebar, reloadProjects } from './features/sidebar/Sidebar'
import { startPtyStream } from './features/terminal/registry'
import { WorktreeView } from './features/worktree/WorktreeView'
import { api, call } from './lib/api'
import { findWorktree, useStore } from './store'

export function App(): ReactNode {
  const view = useStore((s) => s.view)
  const worktrees = useStore((s) => s.worktrees)

  useEffect(() => {
    const s = useStore.getState()
    void reloadProjects()
    call('live:list').then((list) => list.forEach((l) => useStore.getState().setLive(l)))
    // Re-adopt PTYs that survived a renderer reload.
    call('pty:list').then((list) => list.forEach((t) => useStore.getState().addTerminal(t)))
    const offStream = startPtyStream((ptyId, code) => s.markExited(ptyId, code))
    const offLive = api.on('live:status', (l) => useStore.getState().setLive(l))
    const onFocus = (): void => void reloadProjects()
    window.addEventListener('focus', onFocus)
    return () => {
      offStream()
      offLive()
      window.removeEventListener('focus', onFocus)
    }
  }, [])

  let main: ReactNode
  if (view.kind === 'worktree') {
    const wt = findWorktree(worktrees, view.path)
    main = wt ? <WorktreeView key={wt.path} wt={wt} /> : <Empty title="Worktree não encontrada">Ela pode ter sido removida fora do iaIDE.</Empty>
  } else if (view.kind === 'config') main = <ConfigView />
  else if (view.kind === 'settings') main = <PricingView />
  else main = <Overview />

  return (
    <Group orientation="horizontal" className="h-full">
      <Panel defaultSize={264} minSize={210} maxSize={420}>
        <Sidebar />
      </Panel>
      <Separator className="w-px bg-line hover:bg-focus" />
      <Panel minSize={600}>
        <main className="h-full min-w-0 bg-ground">{main}</main>
      </Panel>
    </Group>
  )
}
