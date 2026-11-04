import { ArrowLeft, Store, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { groupSkills, skillActions, skillBadge } from '@shared/skillsMarket'
import type { SkillInfo, Worktree } from '@shared/types'
import { Button, ErrorNote, inputClass } from '../../components/ui'
import { call, errorText, useEvent, useQuery } from '../../lib/api'
import { useStore } from '../../store'

/** Skills Claude Code loads in this worktree: Projeto, Global, Plugins; view SKILL.md, remove, update. */
export function SkillsPanel({ wt }: { wt: Worktree }): ReactNode {
  const list = useQuery(() => call('skills:list', wt.path), [wt.path])
  // Remote versions are checked each time the tab opens (this panel mounts with the tab).
  const updates = useQuery(() => call('skills:updates', wt.path), [wt.path])
  useEvent('skills:changed', () => {
    list.reload()
    updates.reload()
  })
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<SkillInfo | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const groups = groupSkills(list.data ?? [], query)
  const badgeOf = (s: SkillInfo): ReturnType<typeof skillBadge> => {
    const u = updates.data?.find((x) => x.scope === s.scope && x.name === s.name)
    return u ? skillBadge(u.meta, u.remote) : null
  }

  async function act(key: string, fn: () => Promise<unknown>): Promise<void> {
    setBusy(key)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  if (open) return <SkillViewer wt={wt} skill={open} onBack={() => setOpen(null)} />

  return (
    <div className="space-y-4 p-4">
      <div className="flex gap-2">
        <input aria-label="Buscar skills" className={inputClass} placeholder="Buscar skills…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button
          className="h-8 shrink-0"
          onClick={() => useStore.getState().setView({ kind: 'marketplace', projectId: wt.projectId, worktreePath: wt.path })}
        >
          <Store size={12} /> Buscar no Marketplace
        </Button>
      </div>
      {list.error && <ErrorNote>{list.error}</ErrorNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
      {list.data &&
        groups.map((g) => (
          <section key={g.scope}>
            <h3 className="mb-1.5 text-[13px] font-semibold">
              {g.title}
              <span className="num ml-1.5 font-normal text-ink-faint">{g.count}</span>
            </h3>
            {g.empty ? (
              <p className="text-xs text-ink-muted">{g.empty}</p>
            ) : (
              <ul className="space-y-px">
                {g.skills.map((s) => {
                  const actions = skillActions(s)
                  const badge = badgeOf(s)
                  const key = `${s.scope}:${s.name}`
                  return (
                    <li key={key} className="group flex items-start gap-2 rounded-[5px] hover:bg-raised/50">
                      <button className="min-w-0 flex-1 px-2 py-1.5 text-left" onClick={() => setOpen(s)}>
                        <span className="flex items-center gap-2">
                          <span className="truncate font-mono text-xs text-ink">{s.name}</span>
                          {badge && <span className="shrink-0 rounded-[3px] border border-wait/40 px-1.5 text-2xs leading-4 text-wait">{badge.badge}</span>}
                        </span>
                        {s.description && <span className="mt-0.5 line-clamp-2 block text-2xs text-ink-muted">{s.description}</span>}
                        {actions.note && <span className="mt-0.5 block text-2xs text-ink-faint">{actions.note}</span>}
                      </button>
                      <div className="flex shrink-0 items-center gap-1 py-1.5 pr-1.5">
                        {badge && s.scope !== 'plugin' && (
                          <Button size="sm" disabled={busy !== null} onClick={() => act(`u:${key}`, () => call('skills:update', wt.path, s.scope as 'user' | 'project', s.name))}>
                            {busy === `u:${key}` ? 'Atualizando…' : badge.action}
                          </Button>
                        )}
                        {actions.canRemove && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Remover ${s.name}`}
                            disabled={busy !== null}
                            onClick={() => act(`r:${key}`, () => call('skills:remove', wt.path, s.scope as 'user' | 'project', s.name))}
                          >
                            <Trash2 size={12} /> Remover
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ))}
    </div>
  )
}

function SkillViewer({ wt, skill, onBack }: { wt: Worktree; skill: SkillInfo; onBack: () => void }): ReactNode {
  const md = useQuery(() => call('skills:read', wt.path, skill.scope, skill.name), [wt.path, skill.scope, skill.name])
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onBack}>
          <ArrowLeft size={12} /> Voltar
        </Button>
        <span className="truncate font-mono text-xs text-ink">{skill.name}</span>
      </div>
      {md.error ? (
        <ErrorNote>{md.error}</ErrorNote>
      ) : md.data === null ? (
        <p className="text-xs text-ink-muted">Carregando…</p>
      ) : (
        <pre className="overflow-x-auto rounded-[5px] border border-line-soft bg-ground p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink/85 selectable">
          {md.data}
        </pre>
      )}
    </div>
  )
}
