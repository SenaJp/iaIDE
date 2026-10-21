import { type ReactNode, useEffect, useState } from 'react'
import { DEFAULT_PRICING } from '@shared/pricing'
import type { ModelPrice, PricingTable } from '@shared/types'
import { Button } from '../../components/ui'
import { call } from '../../lib/api'
import { PageHeader } from '../config/ConfigPanel'

const COLS: { key: keyof ModelPrice; label: string }[] = [
  { key: 'input', label: 'Entrada' },
  { key: 'output', label: 'Saída' },
  { key: 'cacheWrite5m', label: 'Cache 5 min' },
  { key: 'cacheWrite1h', label: 'Cache 1 h' },
  { key: 'cacheRead', label: 'Cache lido' }
]

export function PricingView(): ReactNode {
  const [table, setTable] = useState<PricingTable | null>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    call('pricing:get').then(setTable)
  }, [])
  if (!table) return null

  const set = (model: string, key: keyof ModelPrice, v: string): void => {
    setSaved(false)
    setTable({ ...table, [model]: { ...table[model], [key]: Number(v) || 0 } })
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Preços dos modelos" sub="Dólares por milhão de tokens. Usados para estimar o custo de cada mensagem; ao salvar, todo o histórico é recalculado.">
        <Button variant="ghost" onClick={() => setTable({ ...DEFAULT_PRICING })}>
          Restaurar padrão
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            call('pricing:set', table).then(() => setSaved(true))
          }}
        >
          {saved ? 'Preços salvos' : 'Salvar preços'}
        </Button>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <table className="text-xs">
          <thead>
            <tr className="text-left text-ink-muted">
              <th className="pr-6 pb-2 font-medium">Modelo</th>
              {COLS.map((c) => (
                <th key={c.key} className="pr-3 pb-2 text-right font-medium">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.keys(table)
              .sort()
              .map((m) => (
                <tr key={m} className="border-t border-line-soft">
                  <td className="py-1 pr-6 font-mono">{m}</td>
                  {COLS.map((c) => (
                    <td key={c.key} className="py-1 pr-3">
                      <input
                        aria-label={`${m} ${c.label}`}
                        type="number"
                        step="0.01"
                        min="0"
                        value={table[m][c.key]}
                        onChange={(e) => set(m, c.key, e.target.value)}
                        className="num h-7 w-24 rounded-[4px] border border-line bg-ground px-2 text-right selectable focus:border-focus focus:outline-none"
                      />
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-4 max-w-xl text-2xs text-ink-faint">
          O custo calculado pelo transcript costuma ficar um pouco abaixo do custo reportado pelo próprio CLI, que inclui chamadas auxiliares
          (títulos, retentativas). Quando o CLI registra o custo da sessão, ele é exibido como valor principal.
        </p>
      </div>
    </div>
  )
}
