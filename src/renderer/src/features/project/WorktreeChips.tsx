import clsx from 'clsx'
import { type ReactNode, useState } from 'react'
import { worktreeMenu } from '@shared/menus'
import { checkoutConfirm } from '@shared/principalBranch'
import type { ChipView } from '@shared/projectView'
import type { Project, Worktree } from '@shared/types'
import { call, copyText, errorText } from '../../lib/api'
import { useStore } from '../../store'
import { reloadProjects } from '../sidebar/Sidebar'
import { closeTerminals, openTerminal } from '../terminal/actions'
import { RemoveDialog } from '../worktree/WorktreeView'

const CHIP = 'no-drag inline-flex h-6 max-w-[240px] items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors duration-150'

/** "Todas" and one chip per worktree: a click filters the chats to it, a right click opens the worktree's menu. */
export function WorktreeChips({ project, chips, owner, onOwner }: { project: Project; chips: ChipView[]; owner: string | null; onOwner: (path: string | null) => void }): ReactNode {
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por worktree">
      {chips.map((c) =>
        c.kind === 'all' ? (
          <button key="all" className={chipClass(owner === null)} aria-pressed={owner === null} onClick={() => onOwner(null)}>
            Todas <span className="num text-ink-faint">{c.count}</span>
          </button>
        ) : c.kind === 'worktree' ? (
          <WorktreeChip key={c.wt.path} chip={c} selected={owner === c.wt.path} onSelect={() => onOwner(owner === c.wt.path ? null : c.wt.path)} />
        ) : (
          <MissingChip key={`missing:${c.branch}`} project={project} branch={c.branch} exists={c.exists} onError={setError} />
        )
      )}
      {error && <span className="text-2xs break-words text-err selectable">{error}</span>}
    </div>
  )
}

function chipClass(selected: boolean): string {
  return clsx(CHIP, selected ? 'border-line bg-raised text-ink' : 'border-line-soft text-ink-muted hover:border-line hover:text-ink')
}

function WorktreeChip({ chip, selected, onSelect }: { chip: Extract<ChipView, { kind: 'worktree' }>; selected: boolean; onSelect: () => void }): ReactNode {
  const wt = chip.wt
  const termCount = useStore((s) => s.terminals.filter((t) => t.cwd === wt.path).length)
  const [removing, setRemoving] = useState<number | null>(null)

  async function deleteChats(): Promise<void> {
    const ids = await call('sessions:deleteAll', wt.path)
    if (!ids.length) return
    const s = useStore.getState()
    closeTerminals(s.terminals.filter((t) => t.sessionId && ids.includes(t.sessionId)).map((t) => t.ptyId))
    if (ids.includes(s.openSession[wt.path] ?? '')) s.setOpenSession(wt.path, null)
  }

  async function menu(): Promise<void> {
    const choice = await call('menu:popup', worktreeMenu({ isMain: wt.isMain, hasBranch: wt.branch !== null, terminals: termCount }))
    if (!choice) return
    if (choice === 'newClaude') await openTerminal(wt.path, 'new')
    else if (choice === 'newShell') await openTerminal(wt.path, 'shell')
    else if (choice.startsWith('open:')) await call('shell:open', wt.path, choice.slice(5) as 'finder' | 'vscode' | 'cursor')
    else if (choice === 'copyBranch' && wt.branch) await copyText(wt.branch)
    else if (choice === 'copyPath') await copyText(wt.path)
    else if (choice === 'closeTerminals') closeTerminals(useStore.getState().terminals.filter((t) => t.cwd === wt.path).map((t) => t.ptyId))
    else if (choice === 'deleteChats') await deleteChats()
    else if (choice === 'removeWorktree') setRemoving((await call('worktrees:status', wt.path).catch(() => null))?.dirty ?? 0)
  }

  return (
    <>
      <button
        className={chipClass(selected)}
        aria-pressed={selected}
        title={[wt.title, wt.branch ?? `detached ${wt.head}`, chip.principal && 'Branch principal', wt.ephemeral && 'Temporária: a pasta é apagada ao finalizar'].filter(Boolean).join('\n')}
        onClick={onSelect}
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
      >
        {chip.dot && <span className={clsx('size-1.5 shrink-0 rounded-full', chip.dot === 'wait' ? 'bg-wait pulse-wait' : 'bg-run')} />}
        <span className="min-w-0 truncate font-mono text-[11px]">{wt.branch ?? `detached ${wt.head}`}</span>
        {wt.ephemeral && <span className="shrink-0 text-[10px] text-ink-faint">temporária</span>}
        <span className="num shrink-0 text-ink-faint">{chip.count}</span>
      </button>
      {removing !== null && <RemoveDialog wt={wt} dirty={removing} onClose={() => setRemoving(null)} />}
    </>
  )
}

/** The principal branch with no folder: dimmed; a click offers to check it out in the root folder. */
function MissingChip({ project, branch, exists, onError }: { project: Project; branch: string; exists: boolean; onError: (e: string | null) => void }): ReactNode {
  const [busy, setBusy] = useState(false)

  async function checkout(): Promise<void> {
    const s = useStore.getState()
    const root: Worktree | undefined = (s.worktrees[project.id] ?? []).find((w) => w.isMain)
    if (!root) return
    const c = checkoutConfirm(root.branch, branch, s.terminals.filter((t) => t.cwd === root.path).length)
    if (!(await call('dialog:confirm', c.message, c.detail, 'Trocar'))) return
    setBusy(true)
    onError(null)
    try {
      await call('worktrees:checkoutPrincipal', project.id)
      await reloadProjects()
    } catch (e) {
      onError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      className={clsx(CHIP, 'border-dashed border-line text-ink-faint opacity-70 hover:opacity-100 disabled:hover:opacity-70')}
      disabled={!exists || busy}
      title={exists ? 'Branch principal sem pasta aberta: fazer checkout na pasta raiz' : 'Branch principal não encontrada'}
      onClick={() => void checkout()}
    >
      <span className="min-w-0 truncate font-mono text-[11px]">{branch}</span>
      <span className="shrink-0 text-[10.5px]">{busy ? 'Trocando…' : exists ? 'Fazer checkout na pasta raiz' : 'não encontrada'}</span>
    </button>
  )
}
