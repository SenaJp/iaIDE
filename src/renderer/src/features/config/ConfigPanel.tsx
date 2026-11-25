import clsx from 'clsx'
import { Activity } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Button, ErrorNote } from '../../components/ui'
import { call, errorText, useQuery } from '../../lib/api'
import { homePath } from '../../lib/format'

const SCOPE_LABEL: Record<string, string> = { user: 'usuário', local: 'local', project: 'projeto', plugin: 'plugin' }

export function ConfigPanel({ cwd }: { cwd: string | null }): ReactNode {
  const q = useQuery(() => call('config:get', cwd), [cwd])
  const [health, setHealth] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const c = q.data

  async function check(): Promise<void> {
    setChecking(true)
    try {
      setHealth(await call('config:mcpHealth', cwd))
    } catch (e) {
      setHealth(errorText(e))
    } finally {
      setChecking(false)
    }
  }

  if (q.error) return <div className="p-4"><ErrorNote>{q.error}</ErrorNote></div>
  if (!c) return null

  return (
    <div className="space-y-6 p-4">
      <Section
        title="Servidores MCP"
        count={c.mcpServers.length}
        action={
          <Button size="sm" onClick={check} disabled={checking}>
            <Activity size={12} /> {checking ? 'Verificando…' : 'Verificar conexão'}
          </Button>
        }
      >
        {c.mcpServers.length === 0 ? (
          <p className="text-xs text-ink-muted">Nenhum servidor MCP configurado para este diretório.</p>
        ) : (
          <table className="w-full table-fixed text-xs">
            <colgroup>
              <col className="w-[34%]" />
              <col className="w-16" />
              <col className="w-12" />
              <col />
            </colgroup>
            <tbody>
              {c.mcpServers.map((m) => (
                <tr key={`${m.scope}:${m.name}`} className="border-t border-line-soft align-top">
                  <td className="truncate py-1.5 pr-2">
                    <span className={clsx('mr-1.5 inline-block size-1.5 rounded-full', m.enabled ? 'bg-ok' : 'bg-line')} title={m.enabled ? 'Ativo' : 'Desativado'} />
                    <span className={clsx('font-medium', !m.enabled && 'text-ink-faint line-through')}>{m.name}</span>
                  </td>
                  <td className="py-1.5 pr-2 text-ink-muted">{SCOPE_LABEL[m.scope]}</td>
                  <td className="py-1.5 pr-2 font-mono text-ink-faint">{m.transport}</td>
                  <td className="truncate py-1.5 font-mono text-ink-faint selectable" title={m.target}>
                    {m.target}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {health && <pre className="mt-2 max-h-60 overflow-auto rounded-[5px] bg-ground p-2.5 font-mono text-[11px] whitespace-pre-wrap text-ink/80 selectable">{health}</pre>}
      </Section>

      <Section title="Skills" count={c.skills.length}>
        {c.skills.length === 0 ? (
          <p className="text-xs text-ink-muted">Nenhuma skill encontrada.</p>
        ) : (
          <ul className="space-y-1.5">
            {c.skills.map((s) => (
              <li key={s.path} className="text-xs">
                <span className="font-mono text-ink">{s.name}</span>
                <span className="ml-2 text-2xs text-ink-faint">{SCOPE_LABEL[s.scope]}</span>
                {s.description && <p className="line-clamp-2 text-2xs text-ink-muted">{s.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Hooks" count={c.hooks.length}>
        {c.hooks.length === 0 ? (
          <p className="text-xs text-ink-muted">Nenhum hook configurado.</p>
        ) : (
          <table className="w-full table-fixed text-xs">
            <colgroup>
              <col className="w-32" />
              <col className="w-20" />
              <col />
            </colgroup>
            <tbody>
              {c.hooks.map((h, i) => (
                <tr key={i} className="border-t border-line-soft align-top">
                  <td className="truncate py-1.5 pr-2">{h.event}</td>
                  <td className="truncate py-1.5 pr-2 font-mono text-ink-faint">{h.matcher}</td>
                  <td className="truncate py-1.5 font-mono text-ink-faint selectable" title={`${h.command}\n${h.source}`}>
                    {h.command}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Permissões" count={c.permissions.allow.length + c.permissions.deny.length + c.permissions.ask.length}>
        {c.permissions.defaultMode && (
          <p className="mb-2 text-xs text-ink-muted">
            Modo padrão <span className="font-mono text-ink">{c.permissions.defaultMode}</span>
          </p>
        )}
        <PermList label="Permitidas" items={c.permissions.allow} cls="text-ok" />
        <PermList label="Perguntar" items={c.permissions.ask} cls="text-wait" />
        <PermList label="Negadas" items={c.permissions.deny} cls="text-err" />
      </Section>

      <Section title="Plugins" count={c.plugins.length}>
        <ul className="flex flex-wrap gap-1.5">
          {c.plugins.map((p) => (
            <li key={p.name} className={clsx('rounded-[4px] border px-2 py-0.5 font-mono text-[11px]', p.enabled ? 'border-line text-ink' : 'border-line-soft text-ink-faint')}>
              {p.name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Arquivos de configuração lidos">
        <ul className="space-y-0.5 font-mono text-[11px]">
          {c.settingsFiles.map((f) => (
            <li key={f.path} className={f.exists ? 'text-ink-muted selectable' : 'text-ink-faint line-through'}>
              {homePath(f.path)}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-2xs text-ink-faint">Valores de variáveis de ambiente e cabeçalhos nunca são exibidos.</p>
      </Section>
    </div>
  )
}

function Section({ title, count, action, children }: { title: string; count?: number; action?: ReactNode; children: ReactNode }): ReactNode {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[13px] font-semibold">
          {title}
          {count !== undefined && <span className="num ml-1.5 font-normal text-ink-faint">{count}</span>}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function PermList({ label, items, cls }: { label: string; items: string[]; cls: string }): ReactNode {
  if (!items.length) return null
  return (
    <div className="mb-2">
      <div className={clsx('mb-0.5 text-2xs', cls)}>{label}</div>
      <ul className="flex flex-wrap gap-1">
        {items.map((i) => (
          <li key={i} className="rounded-[3px] bg-line-soft px-1.5 font-mono text-[10.5px] text-ink-muted selectable">
            {i}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ConfigView(): ReactNode {
  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title="Configuração do Claude" sub="Configuração de usuário (~/.claude). Abra uma demanda para ver o que vale naquele diretório." />
      <div className="max-w-3xl">
        <ConfigPanel cwd={null} />
      </div>
    </div>
  )
}

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }): ReactNode {
  return (
    <header className="header-inset drag flex min-h-[42px] items-end justify-between gap-4 border-b border-line px-5 pt-3 pb-3">
      <div className="no-drag min-w-0">
        <h1 className="text-[15px] font-semibold">{title}</h1>
        {sub && <p className="mt-0.5 text-xs text-ink-muted">{sub}</p>}
      </div>
      <div className="no-drag flex shrink-0 gap-2">{children}</div>
    </header>
  )
}

