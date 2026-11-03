import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { Pin, PinOff, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { call, useQuery } from '../../lib/api'
import { ago } from '../../lib/format'
import { useStore } from '../../store'
import { stateColor } from '../../components/ui'
import { savePrefs } from '../settings/PreferencesView'
import { closeTerminals, openTerminal } from '../terminal/actions'

const RECENT_MS = 15 * 60_000
const LIMIT = 6

interface Chat {
  sessionId: string
  title: string
  lastAt: number
  ptyId: string | null
  pinned: boolean
  /** Has a transcript in the index (pin/rename/delete only apply then). */
  indexed: boolean
}

/**
 * Chats of a worktree: pinned first, then by last interaction (transcript writes + live hook events), newest first.
 * Open tabs and pinned chats are always listed; other past conversations only for the worktree being viewed.
 */
export function ChatList({ path, active }: { path: string; active: boolean }): ReactNode {
  const open = useStore(useShallow((s) => s.terminals.filter((t) => t.cwd === path && t.mode !== 'shell' && t.sessionId)))
  const activePty = useStore((s) => (s.view.kind === 'worktree' && s.view.path === path ? (s.activePty[path] ?? null) : null))
  const live = useStore((s) => s.live)
  const [editing, setEditing] = useState<string | null>(null)
  const q = useQuery(() => call('sessions:list', { worktreePath: path, limit: LIMIT, pinnedFirst: true }), [path], { refreshOn: 'index' })

  const byId = new Map<string, Chat>()
  for (const s of q.data ?? []) {
    if (!active && !s.pinnedAt && !open.some((t) => t.sessionId === s.id)) continue
    byId.set(s.id, { sessionId: s.id, title: s.title, lastAt: s.lastAt, ptyId: null, pinned: s.pinnedAt !== null, indexed: true })
  }
  for (const t of open) {
    const id = t.sessionId!
    // A chat that has not written its transcript yet (e.g. right after /clear) is the newest one.
    const base = byId.get(id) ?? { sessionId: id, title: 'Nova conversa', lastAt: Number.MAX_SAFE_INTEGER, pinned: false, indexed: false }
    byId.set(id, { ...base, ptyId: t.ptyId })
  }
  const chats = [...byId.values()]
    .map((c) => ({ ...c, lastAt: c.lastAt === Number.MAX_SAFE_INTEGER ? c.lastAt : Math.max(c.lastAt, live[c.sessionId]?.at ?? 0) }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastAt - a.lastAt)
  if (!chats.length) return null

  function select(c: Chat): void {
    const s = useStore.getState()
    if (c.ptyId) {
      s.setView({ kind: 'worktree', path })
      s.setActivePty(path, c.ptyId)
    } else {
      void openTerminal(path, 'resume', c.sessionId)
    }
  }

  async function pin(c: Chat, pinned: boolean): Promise<void> {
    await call('sessions:pin', c.sessionId, pinned)
    q.reload()
  }

  async function remove(c: Chat): Promise<void> {
    if (!(await call('sessions:delete', c.sessionId))) return
    const s = useStore.getState()
    closeTerminals(s.terminals.filter((t) => t.sessionId === c.sessionId).map((t) => t.ptyId))
    if (s.openSession[path] === c.sessionId) s.setOpenSession(path, null)
    q.reload()
  }

  async function rename(c: Chat, title: string): Promise<void> {
    setEditing(null)
    if (title.trim() === c.title) return
    await call('sessions:rename', c.sessionId, title)
    q.reload()
  }

  function details(c: Chat): void {
    const s = useStore.getState()
    s.setView({ kind: 'worktree', path })
    s.setOpenSession(path, c.sessionId)
    s.setInspectorTab('sessions')
    if (!s.prefs.showInspector) void savePrefs({ ...s.prefs, showInspector: true })
  }

  async function menu(c: Chat): Promise<void> {
    const choice = await call('menu:popup', [
      { id: 'open', label: c.ptyId ? 'Ir para a aba' : 'Retomar conversa' },
      { id: 'details', label: 'Ver detalhes', enabled: c.indexed },
      { separator: true },
      { id: 'pin', label: c.pinned ? 'Desafixar' : 'Fixar no topo', enabled: c.indexed },
      { id: 'rename', label: 'Renomear…', enabled: c.indexed },
      { separator: true },
      { id: 'copyId', label: 'Copiar ID da sessão' },
      { id: 'copyResume', label: 'Copiar comando para retomar' },
      { id: 'reveal', label: 'Mostrar transcript no Finder', enabled: c.indexed },
      { separator: true },
      { id: 'close', label: 'Fechar aba', enabled: c.ptyId !== null },
      { id: 'delete', label: 'Apagar conversa…', enabled: c.indexed }
    ])
    if (choice === 'open') select(c)
    else if (choice === 'details') details(c)
    else if (choice === 'pin') await pin(c, !c.pinned)
    else if (choice === 'rename') setEditing(c.sessionId)
    else if (choice === 'copyId') await navigator.clipboard.writeText(c.sessionId)
    else if (choice === 'copyResume') await navigator.clipboard.writeText(`cd ${shellQuote(path)} && claude --resume ${c.sessionId}`)
    else if (choice === 'reveal') await call('sessions:reveal', c.sessionId)
    else if (choice === 'close' && c.ptyId) closeTerminals([c.ptyId])
    else if (choice === 'delete') await remove(c)
  }

  return (
    <ul className="mt-px mb-1 ml-[11px] border-l border-line-soft pl-1.5">
      {chats.map((c) => {
        const state = live[c.sessionId]?.state
        const recent = c.ptyId !== null || Date.now() - c.lastAt < RECENT_MS
        return (
          <li key={c.sessionId}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => editing !== c.sessionId && select(c)}
              onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && select(c)}
              onContextMenu={(e) => {
                e.preventDefault()
                void menu(c)
              }}
              title={c.ptyId ? c.title : `${c.title}\nRetomar conversa`}
              className={clsx(
                'group/chat flex h-6 w-full cursor-default items-center gap-1.5 rounded-[4px] px-1.5 text-left text-[12px]',
                c.ptyId && c.ptyId === activePty ? 'bg-raised text-ink' : recent ? 'text-ink/90 hover:bg-raised/50' : 'text-ink-faint hover:bg-raised/50 hover:text-ink-muted'
              )}
            >
              <span
                className={clsx(
                  'size-1.5 shrink-0 rounded-full',
                  c.ptyId ? stateColor(state && state !== 'exited' ? state : 'idle') : 'bg-transparent',
                  state === 'waiting' && 'pulse-wait'
                )}
              />
              {editing === c.sessionId ? (
                <input
                  autoFocus
                  defaultValue={c.title}
                  aria-label="Nome da conversa"
                  className="min-w-0 flex-1 rounded-[3px] border border-focus bg-ground px-1 text-[12px] text-ink outline-none"
                  onFocus={(e) => e.target.select()}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => void rename(c, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') setEditing(null)
                  }}
                />
              ) : (
                <span className={clsx('min-w-0 flex-1 truncate', recent && 'font-medium')} onDoubleClick={() => c.indexed && setEditing(c.sessionId)}>
                  {c.title}
                </span>
              )}
              {c.pinned && <Pin size={10} className="shrink-0 text-ink-faint group-hover/chat:hidden" aria-label="Fixada" />}
              <span className="num shrink-0 text-[10px] text-ink-faint group-hover/chat:hidden">
                {c.lastAt === Number.MAX_SAFE_INTEGER ? 'nova' : ago(c.lastAt)}
              </span>
              {c.indexed && editing !== c.sessionId && (
                <span className="hidden shrink-0 items-center group-hover/chat:flex">
                  <ChatAction label={c.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => void pin(c, !c.pinned)}>
                    {c.pinned ? <PinOff size={11} /> : <Pin size={11} />}
                  </ChatAction>
                  <ChatAction label="Apagar conversa" danger onClick={() => void remove(c)}>
                    <Trash2 size={11} />
                  </ChatAction>
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function ChatAction({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: ReactNode }): ReactNode {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={clsx('flex size-5 items-center justify-center rounded-[3px] text-ink-faint hover:bg-panel', danger ? 'hover:text-err' : 'hover:text-ink')}
    >
      {children}
    </button>
  )
}

function shellQuote(s: string): string {
  return /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`
}
