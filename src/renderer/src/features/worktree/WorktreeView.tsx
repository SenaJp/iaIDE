import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Code2, FolderOpen, GitBranch, KeyRound, MousePointer2, PanelRightClose, PanelRightOpen, Trash, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import type { Worktree } from '@shared/types'
import { Button, Dialog, ErrorNote, IconButton, Tabs } from '../../components/ui'
import { call, errorText, useQuery } from '../../lib/api'
import { homePath } from '../../lib/format'
import { type InspectorTab, useStore } from '../../store'
import { ConfigPanel } from '../config/ConfigPanel'
import { DecisionsPanel } from '../decisions/DecisionsPanel'
import { EnvPanel } from '../env/EnvPanel'
import { SessionDetail } from '../sessions/SessionDetail'
import { SessionsList } from '../sessions/SessionsList'
import { SkillsPanel } from '../skills/SkillsPanel'
import { savePrefs } from '../settings/PreferencesView'
import { reloadProjects } from '../sidebar/Sidebar'
import { TerminalArea } from '../terminal/TerminalArea'
import { UsagePanel } from '../usage/UsagePanel'

export function WorktreeView({ wt }: { wt: Worktree }): ReactNode {
  const showInspector = useStore((s) => s.prefs.showInspector)
  return (
    <div className="flex h-full flex-col">
      <WorktreeHeader wt={wt} />
      <Group orientation="horizontal" className="min-h-0 flex-1">
        <Panel id="terminal" minSize={360} defaultSize="58">
          <TerminalArea cwd={wt.path} />
        </Panel>
        {showInspector && (
          <>
            <Separator className="w-px bg-line transition-colors hover:bg-focus data-[separator=active]:bg-focus" />
            <Panel id="inspector" minSize={340} defaultSize="42">
              <Inspector wt={wt} />
            </Panel>
          </>
        )}
      </Group>
    </div>
  )
}

function WorktreeHeader({ wt }: { wt: Worktree }): ReactNode {
  const status = useQuery(() => call('worktrees:status', wt.path), [wt.path], { refreshOn: 'index' })
  const [removing, setRemoving] = useState(false)
  const showInspector = useStore((st) => st.prefs.showInspector)
  const toggleInspector = (): void => {
    const prefs = useStore.getState().prefs
    void savePrefs({ ...prefs, showInspector: !prefs.showInspector })
  }
  const envOpen = useStore((st) => st.prefs.showInspector && st.inspectorTab === 'env')
  const openEnv = (): void => {
    const st = useStore.getState()
    st.setInspectorTab('env')
    if (!st.prefs.showInspector) void savePrefs({ ...st.prefs, showInspector: true })
  }
  const project = useStore((st) => st.projects.find((p) => p.id === wt.projectId) ?? null)
  const s = status.data
  return (
    <header className="header-inset drag flex h-[42px] shrink-0 items-center gap-3 border-b border-line px-4">
      <div className="no-drag flex min-w-0 flex-1 items-baseline gap-3">
        {project && (
          // The way back to the project's chats, now that the sidebar lists only projects.
          <span className="flex max-w-[30%] shrink-0 items-baseline gap-1.5">
            <button
              className="truncate rounded-[3px] font-cond text-[15px] font-medium text-ink-muted hover:text-ink"
              title={`Voltar para ${project.name}`}
              onClick={() => useStore.getState().setView({ kind: 'project', id: project.id })}
            >
              {project.name}
            </button>
            <span className="text-ink-faint" aria-hidden>
              /
            </span>
          </span>
        )}
        <h1 className="max-w-[45%] shrink-0 truncate font-cond text-[15px] font-semibold">{wt.title}</h1>
        <span className="flex shrink-0 items-center gap-1 font-mono text-xs text-ink-muted">
          <GitBranch size={12} /> {wt.branch ?? `detached ${wt.head}`}
        </span>
        {s && (
          <span className="num flex shrink-0 gap-2 text-2xs">
            {s.dirty > 0 ? <span className="text-wait">{s.dirty} alterados</span> : <span className="text-ink-faint">limpo</span>}
            {s.ahead > 0 && <span className="text-run">↑{s.ahead}</span>}
            {s.behind > 0 && <span className="text-err">↓{s.behind}</span>}
          </span>
        )}
        <span className="min-w-0 truncate font-mono text-2xs text-ink-faint selectable" title={wt.path}>
          {homePath(wt.path)}
        </span>
      </div>
      <div className="no-drag flex shrink-0 gap-0.5">
        <IconButton label="Abrir no Finder" onClick={() => call('shell:open', wt.path, 'finder')}>
          <FolderOpen size={14} />
        </IconButton>
        <IconButton label="Abrir no VS Code" onClick={() => call('shell:open', wt.path, 'vscode')}>
          <Code2 size={14} />
        </IconButton>
        <IconButton label="Abrir no Cursor" onClick={() => call('shell:open', wt.path, 'cursor')}>
          <MousePointer2 size={14} />
        </IconButton>
        {!wt.isMain && (
          <IconButton label="Remover worktree" onClick={() => setRemoving(true)}>
            <Trash2 size={14} />
          </IconButton>
        )}
        <span className="mx-1 w-px self-stretch bg-line-soft" />
        <IconButton label="Variáveis de ambiente" onClick={openEnv} className={clsx(envOpen && 'bg-raised text-ink')}>
          <KeyRound size={14} />
        </IconButton>
        <IconButton label={showInspector ? 'Esconder painel lateral' : 'Mostrar painel lateral'} onClick={toggleInspector}>
          {showInspector ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
        </IconButton>
        <IconButton label="Limpar conversas e worktrees antigas" onClick={() => useStore.getState().setCleanupOpen(true)}>
          <Trash size={14} />
        </IconButton>
      </div>
      {removing && <RemoveDialog wt={wt} dirty={s?.dirty ?? 0} onClose={() => setRemoving(false)} />}
    </header>
  )
}

export function RemoveDialog({ wt, dirty, onClose }: { wt: Worktree; dirty: number; onClose: () => void }): ReactNode {
  const [force, setForce] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const terminals = useStore(useShallow((s) => s.terminals.filter((t) => t.cwd === wt.path)))

  async function remove(): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      for (const t of terminals) await call('pty:kill', t.ptyId)
      await call('worktrees:remove', wt.path, force)
      useStore.getState().setView({ kind: 'overview' })
      await reloadProjects()
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Remover worktree"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" disabled={busy || (dirty > 0 && !force)} onClick={remove}>
            {busy ? 'Removendo…' : 'Remover worktree'}
          </Button>
        </>
      }
    >
      <p className="text-[13px]">
        A pasta <span className="font-mono text-xs">{homePath(wt.path)}</span> será apagada. A branch{' '}
        <span className="font-mono text-xs">{wt.branch}</span> continua no repositório, e o histórico das conversas fica guardado.
      </p>
      {terminals.length > 0 && <p className="mt-2 text-xs text-ink-muted">{terminals.length} terminal(is) abertos nesta demanda serão encerrados.</p>}
      {dirty > 0 && (
        <label className="mt-3 flex items-start gap-2 text-xs text-wait">
          <input type="checkbox" className="mt-0.5" checked={force} onChange={(e) => setForce(e.target.checked)} />
          Há {dirty} arquivo(s) alterados sem commit. Marque para descartar essas alterações e remover mesmo assim.
        </label>
      )}
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </Dialog>
  )
}

function Inspector({ wt }: { wt: Worktree }): ReactNode {
  const tab = useStore((s) => s.inspectorTab)
  const setTab = useStore((s) => s.setInspectorTab)
  const openSession = useStore((s) => s.openSession[wt.path] ?? null)
  const setOpenSession = useStore((s) => s.setOpenSession)
  const [envSeen, setEnvSeen] = useState(tab === 'env')
  if (tab === 'env' && !envSeen) setEnvSeen(true)
  const open = (id: string): void => {
    setOpenSession(wt.path, id)
    setTab('sessions')
  }

  return (
    <div className="flex h-full flex-col bg-panel">
      <Tabs<InspectorTab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'sessions', label: 'Conversas' },
          { id: 'usage', label: 'Uso' },
          { id: 'decisions', label: 'Decisões' },
          { id: 'config', label: 'MCPs e config' },
          { id: 'skills', label: 'Skills' },
          { id: 'env', label: 'Variáveis' }
        ]}
      />
      <div className={clsx('min-h-0 flex-1', (tab === 'sessions' && openSession) || tab === 'env' ? 'overflow-hidden' : 'overflow-y-auto')}>
        {tab === 'sessions' &&
          (openSession ? (
            <SessionDetail sessionId={openSession} onBack={() => setOpenSession(wt.path, null)} />
          ) : (
            <SessionsList filter={{ worktreePath: wt.path }} onOpen={open} />
          ))}
        {tab === 'usage' && <UsagePanel worktreePath={wt.path} onOpenSession={open} />}
        {tab === 'decisions' && <DecisionsPanel filter={{ worktreePath: wt.path }} onOpenSession={open} />}
        {tab === 'config' && <ConfigPanel cwd={wt.path} />}
        {tab === 'skills' && <SkillsPanel wt={wt} />}
        {/* Stays mounted once opened, so unsaved edits survive switching tabs. */}
        {envSeen && (
          <div className={clsx('h-full', tab !== 'env' && 'hidden')}>
            <EnvPanel cwd={wt.path} />
          </div>
        )}
      </div>
    </div>
  )
}
