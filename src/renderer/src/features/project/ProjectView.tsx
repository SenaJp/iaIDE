import clsx from 'clsx'
import { LayoutGrid, List, Plus, Search, X } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { ownerPath } from '@shared/chats'
import { withProjectLayout } from '@shared/preferences'
import { principalRows } from '@shared/principalBranch'
import {
  type ChatFilters,
  DEFAULT_FILTERS,
  PAGE_SIZE,
  type ProjectChat,
  STATUS_FILTERS,
  chatGroups,
  emptyState,
  filterChats,
  pageOf,
  projectChats,
  projectStats,
  worktreeChips
} from '@shared/projectView'
import { isFindKey } from '@shared/shortcuts'
import type { ProjectLayout, Worktree } from '@shared/types'
import { Button, Empty, ErrorNote, IconButton } from '../../components/ui'
import { call, useQuery } from '../../lib/api'
import { useStore } from '../../store'
import { useChatActions } from '../sessions/chatCardParts'
import type { ChatRef } from '../sessions/sessionMenu'
import { savePrefs } from '../settings/PreferencesView'
import { ChatGrid } from './ChatGrid'
import { ProjectHeader } from './ProjectHeader'
import { ReadmeBlurb } from './ReadmeBlurb'
import { WorktreeChips } from './WorktreeChips'
import { newProjectChat } from './projectActions'

const NO_WORKTREES: Worktree[] = []
/** Every chat of the project is fetched at once, so search, filters and counts cover all of them; only `PAGE_SIZE` render at a time. */
const FETCH_LIMIT = 2000

/** Every chat of a project, with its README on top. */
export function ProjectView({ id }: { id: string }): ReactNode {
  const project = useStore((s) => s.projects.find((p) => p.id === id) ?? null)
  const list = useStore((s) => s.worktrees[id] ?? NO_WORKTREES)
  const principal = useStore((s) => s.principals[id] ?? null)
  const live = useStore((s) => s.live)
  const seen = useStore((s) => s.seen)
  const layout = useStore((s) => s.prefs.projectLayout)
  const paths = useMemo(() => list.map((w) => w.path), [list])
  // Chat tabs open in the project's worktrees, as "session\npty\ncwd" keys so the shallow compare holds between renders.
  const open = useStore(
    useShallow((s) =>
      s.terminals.filter((t) => t.mode !== 'shell' && t.sessionId && ownerPath(t.cwd, paths) !== null).map((t) => `${t.sessionId}\n${t.ptyId}\n${t.cwd}`)
    )
  )
  const q = useQuery(() => call('sessions:list', { projectId: id, limit: FETCH_LIMIT, sidebar: true }), [id], { refreshOn: 'index' })
  const [filters, setFilters] = useState<ChatFilters>(DEFAULT_FILTERS)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const search = useRef<HTMLInputElement>(null)

  const chats = useMemo(
    () =>
      projectChats({
        sessions: q.data ?? [],
        open: open.map((k) => {
          const [sessionId, ptyId, cwd] = k.split('\n')
          return { sessionId, ptyId, cwd }
        }),
        live,
        seen,
        worktrees: paths
      }),
    [q.data, open, live, seen, paths]
  )

  // ⌘F focuses the search; nothing else on this screen takes the key.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!isFindKey(e, window.iaide.platform)) return
      e.preventDefault()
      search.current?.focus()
      search.current?.select()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const actions = useChatActions(
    (c): ChatRef => ({ sessionId: c.sessionId, cwd: (c as ProjectChat).owner ?? project?.repoPath ?? '', ptyId: c.ptyId, indexed: c.indexed, pinned: c.pinned }),
    q.reload
  )

  if (!project) return <Empty title="Projeto não encontrado">Ele pode ter sido removido do IAide.</Empty>

  // A chip whose worktree is gone filters nothing.
  const owner = filters.owner !== null && paths.includes(filters.owner) ? filters.owner : null
  const applied = { ...filters, owner }
  const visible = filterChats(chats, applied)
  const page = pageOf(chatGroups(visible, Date.now()), limit)
  const empty = emptyState(chats.length, visible.length)
  const loaded = q.data !== null
  const branchByPath = new Map(list.map((w) => [w.path, w.branch ?? `detached ${w.head}`]))

  const setFilter = (patch: Partial<ChatFilters>): void => {
    setFilters({ ...applied, ...patch })
    setLimit(PAGE_SIZE)
  }
  const setLayout = (l: ProjectLayout): void => void savePrefs(withProjectLayout(useStore.getState().prefs, l))

  return (
    <div className="flex h-full flex-col">
      <ProjectHeader project={project} stats={loaded ? projectStats(chats, list.length) : null} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="px-6 pt-4 pb-5">
          <ReadmeBlurb projectId={project.id} name={project.name} />
        </div>

        <div className="sticky top-0 z-10 space-y-2.5 border-y border-line-soft bg-ground/90 px-6 py-2.5 backdrop-blur">
          <WorktreeChips project={project} chips={worktreeChips(principalRows(list, principal), chats)} owner={owner} onOwner={(o) => setFilter({ owner: o })} />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-7 w-64 items-center gap-1.5 rounded-[5px] border border-line bg-panel px-2 focus-within:border-focus">
              <Search size={13} className="shrink-0 text-ink-faint" />
              <input
                ref={search}
                value={filters.query}
                placeholder="Buscar chats"
                aria-label="Buscar chats pelo título"
                // The label's border shows the focus; the global focus ring would draw a second box inside it.
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-faint focus-visible:outline-none"
                onChange={(e) => setFilter({ query: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && filters.query) {
                    e.preventDefault()
                    setFilter({ query: '' })
                  }
                }}
              />
              {filters.query ? (
                <button className="text-ink-faint hover:text-ink" aria-label="Limpar busca" onClick={() => setFilter({ query: '' })}>
                  <X size={12} />
                </button>
              ) : (
                <kbd className="font-sans text-2xs text-ink-faint">{window.iaide.platform === 'darwin' ? '⌘F' : 'Ctrl+F'}</kbd>
              )}
            </label>
            <div className="flex h-7 items-center rounded-[5px] border border-line p-0.5" role="group" aria-label="Filtrar por estado">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.id}
                  aria-pressed={filters.status === f.id}
                  onClick={() => setFilter({ status: f.id })}
                  className={clsx(
                    'h-full rounded-[3px] px-2.5 text-xs transition-colors duration-150',
                    filters.status === f.id ? 'bg-raised font-medium text-ink' : 'text-ink-muted hover:text-ink'
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-0.5" role="group" aria-label="Exibição">
              <IconButton label="Exibir em grade" aria-pressed={layout === 'grid'} className={clsx(layout === 'grid' && 'bg-raised text-ink')} onClick={() => setLayout('grid')}>
                <LayoutGrid size={14} />
              </IconButton>
              <IconButton label="Exibir em lista" aria-pressed={layout === 'list'} className={clsx(layout === 'list' && 'bg-raised text-ink')} onClick={() => setLayout('list')}>
                <List size={14} />
              </IconButton>
            </div>
          </div>
        </div>

        <div className="px-6 pt-4 pb-8">
          {q.error && !loaded ? (
            <div className="space-y-2">
              <ErrorNote>{q.error}</ErrorNote>
              <Button size="sm" onClick={q.reload}>
                Tentar de novo
              </Button>
            </div>
          ) : !loaded && chats.length === 0 ? (
            <p className="text-xs text-ink-faint">Carregando chats…</p>
          ) : empty === 'none' ? (
            <Empty
              title="Nenhum chat neste projeto ainda"
              action={
                <Button variant="primary" onClick={() => newProjectChat(project)}>
                  <Plus size={14} /> Novo chat
                </Button>
              }
            >
              Um chat abre o Claude na pasta principal do projeto.
            </Empty>
          ) : empty === 'filtered' ? (
            <Empty title="Nenhum chat com esses filtros" action={<Button onClick={() => setFilter(DEFAULT_FILTERS)}>Limpar filtros</Button>}>
              Tente outra worktree, outro estado ou parte do título.
            </Empty>
          ) : (
            <ChatGrid
              groups={page.groups}
              layout={layout}
              live={live}
              branchOf={owner === null ? (o) => (o ? (branchByPath.get(o) ?? null) : null) : null}
              actions={actions}
              rest={page.rest}
              onMore={() => setLimit(limit + PAGE_SIZE)}
            />
          )}
        </div>
      </div>
    </div>
  )
}
