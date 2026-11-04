import clsx from 'clsx'
import { Download, Plus, RefreshCw, X } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import {
  MARKET_TABS,
  SKM_MSG,
  addRepo,
  categoriesOf,
  filterItems,
  installAction,
  installTargets,
  installedLabels,
  pluginInstalledLabels,
  removeRepo,
  skillsShPrompt,
  type InstallScope,
  type InstalledPlugin,
  type MarketItem,
  type MarketSource
} from '@shared/skillsMarket'
import type { MarketList, MarketStatus } from '@shared/types'
import { Button, Empty, ErrorNote, IconButton, Tabs, inputClass } from '../../components/ui'
import { call, errorText, useEvent, useQuery } from '../../lib/api'
import { findWorktree, useStore } from '../../store'
import { PageHeader } from '../config/ConfigPanel'
import { savePrefs } from '../settings/PreferencesView'

const selectClass = clsx(inputClass.replace('w-full', ''), 'pr-1')

/** Rows rendered at once: the plugin catalog has thousands of items. */
const MAX_ROWS = 200

/** Lists loaded this session, so switching tabs does not re-run the CLI; "Recarregar" bypasses it. */
const memo = new Map<string, MarketList>()

const scopeKey = (s: InstallScope): string => (s.kind === 'global' ? 'global' : s.projectId)

export function MarketplaceView({ projectId, worktreePath }: { projectId?: string; worktreePath?: string }): ReactNode {
  const projects = useStore((s) => s.projects)
  const worktrees = useStore((s) => s.worktrees)
  const [tab, setTab] = useState<MarketSource>(MARKET_TABS[0].source)
  const [target, setTarget] = useState<InstallScope>(() => installTargets(projects, projectId).selected)
  const [reloadNonce, setReloadNonce] = useState(0)
  const targets = installTargets(projects, projectId)
  const targetProject = target.kind === 'project' ? (projects.find((p) => p.id === target.projectId) ?? null) : null
  const origin = worktreePath ? findWorktree(worktrees, worktreePath) : null
  // Installing in "Projeto" writes to the main repo; another worktree of it sees the skill only after a commit/merge.
  const worktreeNote = origin && !origin.isMain && targetProject?.id === origin.projectId ? SKM_MSG.worktreeNote : null

  const status = useQuery(() => call('market:status', targetProject?.id ?? null, tab === 'plugins'), [targetProject?.id, tab, reloadNonce])
  useEvent('skills:changed', () => status.reload())

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Marketplace" sub="Skills e plugins para o Claude Code, globais ou por projeto.">
        <label className="flex items-center gap-2 text-xs whitespace-nowrap text-ink-muted">
          Instalar em
          <select
            aria-label="Destino da instalação"
            className={clsx(selectClass, 'h-7 w-48 py-0')}
            value={scopeKey(target)}
            onChange={(e) => setTarget(targets.options.find((o) => scopeKey(o.scope) === e.target.value)?.scope ?? { kind: 'global' })}
          >
            {targets.options.map((o) => (
              <option key={scopeKey(o.scope)} value={scopeKey(o.scope)}>
                {o.scope.kind === 'global' ? 'Global' : `Projeto: ${o.label}`}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={() => setReloadNonce((n) => n + 1)}>
          <RefreshCw size={12} /> Recarregar
        </Button>
      </PageHeader>
      <Tabs<MarketSource> value={tab} onChange={setTab} tabs={MARKET_TABS.map((t) => ({ id: t.source, label: t.label }))} />
      <TabBody
        key={tab}
        source={tab}
        reloadNonce={reloadNonce}
        target={target}
        dest={targetProject ? targetProject.name : 'global'}
        status={status.data}
        statusError={status.error}
        worktreeNote={worktreeNote}
        onChanged={status.reload}
      />
    </div>
  )
}

function TabBody({
  source,
  reloadNonce,
  target,
  dest,
  status,
  statusError,
  worktreeNote,
  onChanged
}: {
  source: MarketSource
  reloadNonce: number
  target: InstallScope
  dest: string
  status: MarketStatus | null
  statusError: string | null
  worktreeNote: string | null
  onChanged: () => void
}): ReactNode {
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [selected, setSelected] = useState<MarketItem | null>(null)
  const [retry, setRetry] = useState(0)
  const repos = useStore((s) => s.prefs.skillRepos)

  // skills.sh searches on the server: wait for a pause in typing.
  useEffect(() => {
    if (source !== 'skillssh') return
    const t = setTimeout(() => setSearched(query), 300)
    return () => clearTimeout(t)
  }, [query, source])
  const prompt = source === 'skillssh' ? skillsShPrompt(searched) : null

  const key = source === 'skillssh' ? `skillssh:${searched.trim()}` : source === 'github' ? `github:${repos.join(',')}` : source
  // A changed reload nonce ("Recarregar") or retry count ("Tentar de novo") bypasses both caches.
  const seen = useRef({ reloadNonce, retry })
  const list = useQuery(
    async () => {
      const force = seen.current.reloadNonce !== reloadNonce || seen.current.retry !== retry
      seen.current = { reloadNonce, retry }
      const hit = memo.get(key)
      if (hit && !force) return hit
      const fresh = await call('market:list', source, { query: searched, force })
      memo.set(key, fresh)
      return fresh
    },
    [key, reloadNonce, retry],
    { enabled: prompt === null }
  )

  const items = list.data?.items ?? []
  const categories = useMemo(() => categoriesOf(items), [items])
  const shown = source === 'skillssh' ? items : filterItems(items, query, category)

  return (
    <div className="flex min-h-0 flex-1">
      <section className="flex w-[46%] min-w-[320px] shrink-0 flex-col border-r border-line">
        <div className="space-y-2 border-b border-line p-3">
          <div className="flex gap-2">
            <input
              aria-label="Buscar"
              className={clsx(inputClass, 'min-w-0 flex-1')}
              placeholder={source === 'skillssh' ? 'Buscar no skills.sh…' : 'Buscar por nome ou descrição…'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {source !== 'skillssh' && categories.length > 0 && (
              <select
                aria-label={source === 'plugins' ? 'Marketplace' : 'Categoria'}
                className={clsx(selectClass, 'w-44 shrink-0')}
                value={category ?? ''}
                onChange={(e) => setCategory(e.target.value || null)}
              >
                <option value="">{source === 'plugins' ? 'Todos os marketplaces' : 'Todas as categorias'}</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          </div>
          {source === 'github' && <RepoList repos={repos} />}
          {source === 'plugins' && <AddMarketplace onAdded={() => setRetry((n) => n + 1)} />}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {prompt ? (
            <p className="p-4 text-xs text-ink-muted">{prompt}</p>
          ) : list.error ? (
            <div className="space-y-2 p-3">
              <ErrorNote>{list.error}</ErrorNote>
              <Button size="sm" onClick={() => setRetry((n) => n + 1)}>
                Tentar de novo
              </Button>
            </div>
          ) : !list.data ? (
            <p className="p-4 text-xs text-ink-muted">Carregando…</p>
          ) : (
            <>
              {list.data.errors.map((e) => (
                <div key={e} className="px-3 pt-3">
                  <ErrorNote>{e}</ErrorNote>
                </div>
              ))}
              {shown.length === 0 ? (
                <p className="p-4 text-xs text-ink-muted">Nenhum item encontrado.</p>
              ) : (
                <ul>
                  {shown.slice(0, MAX_ROWS).map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      active={selected?.id === item.id}
                      badges={badgesOf(item, status, dest)}
                      onClick={() => setSelected(item)}
                    />
                  ))}
                </ul>
              )}
              {shown.length > MAX_ROWS && (
                <p className="px-3 py-2 text-2xs text-ink-faint">
                  Mostrando {MAX_ROWS} de {shown.length.toLocaleString('pt-BR')}. Refine a busca para ver outros.
                </p>
              )}
            </>
          )}
        </div>
      </section>
      <section className="min-w-0 flex-1 overflow-y-auto">
        {selected ? (
          selected.kind === 'plugin' ? (
            <PluginDetail key={selected.id} item={selected} target={target} status={status} statusError={statusError} onChanged={onChanged} />
          ) : (
            <SkillDetail key={selected.id} item={selected} target={target} dest={dest} status={status} worktreeNote={worktreeNote} onChanged={onChanged} />
          )
        ) : (
          <Empty title="Escolha um item">Veja o SKILL.md e instale globalmente ou em um projeto.</Empty>
        )}
      </section>
    </div>
  )
}

function badgesOf(item: MarketItem, status: MarketStatus | null, dest: string): string[] {
  if (!status) return []
  if (item.kind === 'plugin') return pluginInstalledLabels(item.ref.pluginId ?? '', status.plugins ?? [], status.projectRealPath).map((l) => l.label)
  return installedLabels(status.global.includes(item.name), dest !== 'global' && status.project.includes(item.name) ? dest : null)
}

function ItemRow({ item, active, badges, onClick }: { item: MarketItem; active: boolean; badges: string[]; onClick: () => void }): ReactNode {
  const meta = [item.author, item.source !== 'plugins' ? item.category : undefined].filter(Boolean).join(' · ')
  return (
    <li className="border-b border-line-soft">
      <button onClick={onClick} className={clsx('block w-full px-3 py-2 text-left', active ? 'bg-raised' : 'hover:bg-raised/50')}>
        <div className="flex items-center gap-2">
          <span className="truncate text-[13px] font-medium text-ink">{item.name}</span>
          {badges.map((b) => (
            <Badge key={b}>{b}</Badge>
          ))}
          {item.installs !== undefined && (
            <span className="num ml-auto flex shrink-0 items-center gap-1 text-2xs text-ink-faint" title="Installs">
              <Download size={10} /> {item.installs.toLocaleString('pt-BR')}
            </span>
          )}
        </div>
        {item.description && <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{item.description}</p>}
        {meta && <p className="mt-0.5 truncate text-2xs text-ink-faint">{meta}</p>}
      </button>
    </li>
  )
}

function Badge({ children, tone = 'ok' }: { children: ReactNode; tone?: 'ok' | 'wait' }): ReactNode {
  return (
    <span
      className={clsx(
        'shrink-0 rounded-[3px] border px-1.5 text-2xs leading-4',
        tone === 'ok' ? 'border-ok/40 text-ok' : 'border-wait/40 text-wait'
      )}
    >
      {children}
    </span>
  )
}

function DetailHeader({ item }: { item: MarketItem }): ReactNode {
  return (
    <div>
      <h2 className="text-[15px] font-semibold selectable">{item.name}</h2>
      <p className="mt-0.5 text-2xs text-ink-faint">
        {[...new Set([item.author, item.category, item.installs !== undefined ? `${item.installs.toLocaleString('pt-BR')} installs` : undefined])]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {item.description && <p className="mt-2 text-xs text-ink-muted selectable">{item.description}</p>}
    </div>
  )
}

function SkillDetail({
  item,
  target,
  dest,
  status,
  worktreeNote,
  onChanged
}: {
  item: MarketItem
  target: InstallScope
  dest: string
  status: MarketStatus | null
  worktreeNote: string | null
  onChanged: () => void
}): ReactNode {
  const md = useQuery(() => call('market:skillMd', item), [item.id])
  const [installing, setInstalling] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const installed = !!status && (target.kind === 'global' ? status.global : status.project).includes(item.name)
  const action = installAction({ installed, installing, name: item.name, dest })

  async function install(): Promise<void> {
    setInstalling(true)
    setError(null)
    setDone(null)
    try {
      const r = await call('market:install', item, target)
      if (r) setDone(r.dest)
      onChanged()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setInstalling(false)
    }
  }

  return (
    <div className="space-y-4 p-4">
      <DetailHeader item={item} />
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Button variant="primary" disabled={action.disabled || !status} onClick={install}>
            {action.label}
          </Button>
          <span className="text-2xs text-ink-faint">em {dest === 'global' ? 'Global' : `Projeto ${dest}`}</span>
        </div>
        {done && (
          <div className="text-xs">
            <Badge>{`Instalada (${done})`}</Badge>
            <p className="mt-1 text-ink-muted">{SKM_MSG.available}</p>
            {worktreeNote && done !== 'global' && <p className="mt-0.5 text-ink-faint">Instalada no repo principal: {worktreeNote}.</p>}
          </div>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
      <div>
        <h3 className="mb-1.5 text-xs font-semibold text-ink-muted">SKILL.md</h3>
        {md.error ? (
          <ErrorNote>{md.error}</ErrorNote>
        ) : md.data === null ? (
          <p className="text-xs text-ink-muted">Carregando…</p>
        ) : (
          <pre className="max-h-none overflow-x-auto rounded-[5px] border border-line-soft bg-ground p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink/85 selectable">
            {md.data}
          </pre>
        )}
      </div>
    </div>
  )
}

function PluginDetail({
  item,
  target,
  status,
  statusError,
  onChanged
}: {
  item: MarketItem
  target: InstallScope
  status: MarketStatus | null
  statusError: string | null
  onChanged: () => void
}): ReactNode {
  const id = item.ref.pluginId ?? ''
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const scopes = status ? pluginInstalledLabels(id, status.plugins ?? [], status.projectRealPath) : []
  const targetScope: InstalledPlugin['scope'] = target.kind === 'global' ? 'user' : 'project'
  const projectId = target.kind === 'project' ? target.projectId : null
  const install = installAction({ installed: false, installing: busy === 'install', name: item.name, dest: '' })

  async function run(kind: string, fn: () => Promise<string | null>): Promise<void> {
    setBusy(kind)
    setError(null)
    setMessage(null)
    try {
      const out = await fn()
      if (out !== null) setMessage(out || 'Concluído.')
      onChanged()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4 p-4">
      <DetailHeader item={item} />
      <p className="font-mono text-2xs text-ink-faint selectable">{id}</p>
      {statusError && <ErrorNote>{statusError}</ErrorNote>}
      <div className="space-y-2">
        {!scopes.some((s) => s.scope === targetScope) && (
          <Button variant="primary" disabled={install.disabled || busy !== null || !status} onClick={() => run('install', () => call('plugins:install', id, target))}>
            {install.label}
          </Button>
        )}
        {scopes.map((s) => (
          <div key={s.scope} className="flex items-center gap-2">
            <Badge>{s.label}</Badge>
            <Button size="sm" disabled={busy !== null} onClick={() => run(`update:${s.scope}`, () => call('plugins:update', id, s.scope, projectId))}>
              {busy === `update:${s.scope}` ? 'Atualizando…' : 'Atualizar'}
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={busy !== null}
              onClick={() => run(`uninstall:${s.scope}`, () => call('plugins:uninstall', id, s.scope, projectId))}
            >
              {busy === `uninstall:${s.scope}` ? 'Desinstalando…' : 'Desinstalar'}
            </Button>
          </div>
        ))}
        {message && <pre className="rounded-[5px] bg-ground p-2.5 font-mono text-[11px] whitespace-pre-wrap text-ink/80 selectable">{message}</pre>}
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </div>
  )
}

function RepoList({ repos }: { repos: string[] }): ReactNode {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const save = (next: string[]): Promise<void> => savePrefs({ ...useStore.getState().prefs, skillRepos: next })

  function add(): void {
    const r = addRepo(repos, text)
    if (!r.ok) return setError(r.error)
    setError(null)
    setText('')
    void save(r.repos)
  }

  return (
    <div className="space-y-1.5">
      <ul className="flex flex-wrap gap-1.5">
        {repos.map((r) => (
          <li key={r} className="flex items-center gap-0.5 rounded-[4px] border border-line py-px pr-0.5 pl-2 font-mono text-[11px] text-ink">
            {r}
            <IconButton label={`Remover ${r}`} className="size-5" onClick={() => void save(removeRepo(repos, r))}>
              <X size={11} />
            </IconButton>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input aria-label="Repo GitHub" className={clsx(inputClass, 'h-7')} placeholder="owner/repo" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" disabled={!text.trim()}>
          <Plus size={12} /> Adicionar repo
        </Button>
      </form>
      {error && <p className="text-2xs text-err">{error}</p>}
    </div>
  )
}

function AddMarketplace({ onAdded }: { onAdded: () => void }): ReactNode {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function add(): Promise<void> {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      setMessage((await call('plugins:addMarketplace', text.trim())) || 'Marketplace adicionado.')
      setText('')
      onAdded()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input
          aria-label="Novo marketplace"
          className={clsx(inputClass, 'h-7')}
          placeholder="owner/repo ou URL do marketplace"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" disabled={busy || !text.trim()}>
          <Plus size={12} /> {busy ? 'Adicionando…' : 'Adicionar marketplace'}
        </Button>
      </form>
      {message && <p className="text-2xs text-ink-muted selectable">{message}</p>}
      {error && <p className="text-2xs text-err selectable">{error}</p>}
    </div>
  )
}
