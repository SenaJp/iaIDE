import clsx from 'clsx'
import { type ReactNode, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { UsageGroupBy, UsageRow } from '@shared/types'
import { ErrorNote, Stat, TokenBar, TokenLegend } from '../../components/ui'
import { call, useQuery } from '../../lib/api'
import { shortModel, tokens, usd } from '../../lib/format'

const RANGES = [
  { id: '7', label: '7 dias', days: 7 },
  { id: '30', label: '30 dias', days: 30 },
  { id: '90', label: '90 dias', days: 90 },
  { id: 'all', label: 'Tudo', days: 0 }
] as const
type RangeId = (typeof RANGES)[number]['id']

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function sumRows(rows: UsageRow[]): UsageRow {
  return rows.reduce(
    (a, r) => ({
      ...a,
      input: a.input + r.input,
      output: a.output + r.output,
      cacheWrite: a.cacheWrite + r.cacheWrite,
      cacheRead: a.cacheRead + r.cacheRead,
      costUsd: a.costUsd + r.costUsd,
      messages: a.messages + r.messages
    }),
    { key: 'total', label: 'Total', input: 0, output: 0, cacheWrite: 0, cacheRead: 0, costUsd: 0, messages: 0 }
  )
}

export function UsagePanel({
  projectId,
  worktreePath,
  breakdown,
  onOpenSession
}: {
  projectId?: string
  worktreePath?: string
  /** Extra grouping shown below models (overview: by project; project: by worktree). */
  breakdown?: Extract<UsageGroupBy, 'project' | 'worktree'>
  onOpenSession?: (id: string) => void
}): ReactNode {
  const [range, setRange] = useState<RangeId>('30')
  const days = RANGES.find((r) => r.id === range)!.days
  const sinceMs = useMemo(() => {
    if (!days) return undefined
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - (days - 1))
    return d.getTime()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days])
  const base = { projectId, worktreePath, sinceMs }
  const deps = [projectId, worktreePath, sinceMs]
  const byDay = useQuery(() => call('usage:query', { ...base, groupBy: 'day' }), deps, { refreshOn: 'index' })
  const byModel = useQuery(() => call('usage:query', { ...base, groupBy: 'model' }), deps, { refreshOn: 'index' })
  const bySession = useQuery(() => call('usage:query', { ...base, groupBy: 'session' }), deps, { refreshOn: 'index' })
  const byBreakdown = useQuery(() => call('usage:query', { ...base, groupBy: breakdown ?? 'project' }), [...deps, breakdown], {
    refreshOn: 'index',
    enabled: !!breakdown
  })

  const total = sumRows(byModel.data ?? [])
  const cacheHit = total.cacheRead / Math.max(1, total.cacheRead + total.cacheWrite + total.input)

  const series = useMemo(() => {
    const rows = byDay.data ?? []
    const map = new Map(rows.map((r) => [r.key, r]))
    const start = sinceMs ? new Date(sinceMs) : rows.length ? new Date(rows[0].key + 'T00:00:00') : new Date()
    const out: { day: string; label: string; cost: number; tokens: number }[] = []
    const end = new Date()
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const k = dayKey(d)
      const r = map.get(k)
      out.push({
        day: k,
        label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }),
        cost: r?.costUsd ?? 0,
        tokens: r ? r.input + r.output + r.cacheRead + r.cacheWrite : 0
      })
    }
    return out
  }, [byDay.data, sinceMs])

  const error = byDay.error || byModel.error

  return (
    <div className="space-y-5 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-[5px] bg-ground p-0.5" role="radiogroup" aria-label="Período">
          {RANGES.map((r) => (
            <button
              key={r.id}
              role="radio"
              aria-checked={r.id === range}
              onClick={() => setRange(r.id)}
              className={clsx('h-6 rounded-[4px] px-2.5 text-xs', r.id === range ? 'bg-raised text-ink' : 'text-ink-muted hover:text-ink')}
            >
              {r.label}
            </button>
          ))}
        </div>
        {(byDay.loading || byModel.loading) && <span className="text-2xs text-ink-faint">Atualizando…</span>}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="grid grid-cols-4 gap-4">
        <Stat label="Custo estimado" value={usd(total.costUsd)} />
        <Stat label="Tokens" value={tokens(total.input + total.output + total.cacheRead + total.cacheWrite)} sub={`${tokens(total.output)} de saída`} />
        <Stat label="Respostas" value={total.messages.toLocaleString('pt-BR')} />
        <Stat label="Leitura de cache" value={`${Math.round(cacheHit * 100)}%`} sub="do contexto enviado" />
      </div>

      <div className="space-y-2">
        <TokenBar mix={total} height={8} />
        <TokenLegend mix={total} format={tokens} />
      </div>

      <section>
        <h3 className="mb-2 text-xs font-medium text-ink-muted">Custo por dia</h3>
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke="var(--color-line-soft)" />
              <XAxis dataKey="label" tick={{ fill: 'var(--color-ink-faint)', fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
              <YAxis tick={{ fill: 'var(--color-ink-faint)', fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => usd(v)} width={52} />
              <Tooltip
                cursor={{ fill: 'var(--color-raised)', opacity: 0.6 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null
                  const p = payload[0].payload as (typeof series)[number]
                  return (
                    <div className="rounded-[5px] border border-line bg-panel px-2.5 py-1.5 text-xs shadow-lg">
                      <div className="text-ink-muted">{p.label}</div>
                      <div className="num font-semibold">{usd(p.cost)}</div>
                      <div className="num text-2xs text-ink-faint">{tokens(p.tokens)} tokens</div>
                    </div>
                  )
                }}
              />
              <Bar dataKey="cost" fill="var(--color-tok-read)" radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <BreakdownTable title="Por modelo" rows={byModel.data ?? []} label={(r) => shortModel(r.label)} />
      {breakdown && <BreakdownTable title={breakdown === 'project' ? 'Por projeto' : 'Por demanda'} rows={byBreakdown.data ?? []} />}
      <BreakdownTable title="Conversas mais caras" rows={(bySession.data ?? []).slice(0, 10)} onClick={onOpenSession ? (r) => onOpenSession(r.key) : undefined} />
    </div>
  )
}

function BreakdownTable({
  title,
  rows,
  label = (r) => r.label,
  onClick
}: {
  title: string
  rows: UsageRow[]
  label?: (r: UsageRow) => string
  onClick?: (r: UsageRow) => void
}): ReactNode {
  if (!rows.length) return null
  const max = Math.max(...rows.map((r) => r.costUsd), 1e-9)
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-medium text-ink-muted">{title}</h3>
      <table className="w-full text-xs">
        <thead className="sr-only">
          <tr>
            <th>Nome</th>
            <th>Tokens</th>
            <th>Custo</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.key}
              className={clsx('border-t border-line-soft', onClick && 'cursor-pointer hover:bg-raised/50')}
              onClick={onClick ? () => onClick(r) : undefined}
            >
              <td className="max-w-0 py-1.5 pr-3">
                <div className="truncate" title={r.label}>
                  {label(r)}
                </div>
                <div className="mt-1 h-1 rounded-full bg-line-soft">
                  <div className="h-1 rounded-full bg-tok-read" style={{ width: `${(r.costUsd / max) * 100}%` }} />
                </div>
              </td>
              <td className="num w-16 py-1.5 text-right text-ink-muted">{tokens(r.input + r.output + r.cacheRead + r.cacheWrite)}</td>
              <td className="num w-16 py-1.5 text-right font-medium">{usd(r.costUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
