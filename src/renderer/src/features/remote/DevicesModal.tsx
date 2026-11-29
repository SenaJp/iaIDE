import { type ReactNode, useEffect, useState } from 'react'
import qrcode from 'qrcode-generator'
import { lastSeenText, modalView, revokeConfirm } from '@shared/remote'
import type { RemoteStatus } from '@shared/types'
import { Button, Dialog } from '../../components/ui'
import { call, useEvent } from '../../lib/api'
import { useStore } from '../../store'

/** QR as one SVG path (dark modules on white, the contrast phone cameras need). */
function Qr({ text, size = 168 }: { text: string; size?: number }): ReactNode {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
  return (
    <svg width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`} className="rounded-[6px] bg-white" role="img" aria-label={text}>
      <path d={d} fill="#000" />
    </svg>
  )
}

/** "Aparelhos": pairing QRs while remote access is on, and the paired devices with Revogar. */
export function DevicesModal({ onClose }: { onClose: () => void }): ReactNode {
  const [status, setStatus] = useState<RemoteStatus | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const reload = (): void => void call('remote:status').then(setStatus)
  useEffect(reload, [])
  useEvent('remote:changed', reload)
  // A token lasts 5 minutes: ask for the next one when it expires, with the modal still open.
  useEffect(() => {
    if (!status?.token) return
    const t = setTimeout(reload, Math.max(0, status.token.expiresAt - Date.now()) + 50)
    return () => clearTimeout(t)
  }, [status?.token?.value])

  const revoke = async (id: string, name: string): Promise<void> => {
    if (!(await call('dialog:confirm', revokeConfirm(name), '', 'Revogar'))) return
    await call('remote:revoke', id)
    reload()
  }

  const view = status && modalView({ enabled: status.enabled, error: status.error, addresses: status.addresses, chosen, token: status.token?.value ?? null, fingerprint: status.fingerprint })
  return (
    <Dialog open onClose={onClose} title="Aparelhos" width={560}>
      {view?.kind === 'off' && (
        <div className="text-[13px]">
          <p className="text-ink">{view.text}</p>
          {view.error && <p className="mt-1 text-xs text-err">{view.error}</p>}
          <Button
            className="mt-3"
            size="sm"
            onClick={() => {
              useStore.getState().setView({ kind: 'preferences' })
              onClose()
            }}
          >
            {view.action}
          </Button>
        </div>
      )}
      {view?.kind === 'offline' && <p className="text-[13px] text-ink-muted">{view.text}</p>}
      {view?.kind === 'on' && (
        <div>
          {view.selector && (
            <label className="mb-3 flex items-center gap-2 text-xs text-ink-muted">
              Endereço
              <select className="rounded-[4px] border border-line bg-raised px-2 py-1 text-ink" value={view.address} onChange={(e) => setChosen(e.target.value)}>
                {view.selector.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-4">
            {[view.setup, view.pair].map((q) => (
              <div key={q.label} className="flex flex-col items-center gap-2 rounded-[6px] border border-line-soft p-3">
                <span className="self-start text-[12.5px] font-medium text-ink">{q.label}</span>
                <Qr text={q.url} />
                <span className="w-full break-all text-center font-mono text-[10.5px] text-ink-faint selectable">{q.url.replace(/#t=.*/, '#t=…')}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-2xs text-ink-faint">Primeira vez no aparelho: escaneie o 1, instale e confie no certificado, depois escaneie o 2. O código do 2 vale 5 minutos e uma vez só.</p>
          {view.fingerprint && (
            <p className="mt-2 text-2xs text-ink-muted">
              Impressão digital do certificado: <code className="break-all font-mono text-ink selectable">{view.fingerprint}</code>
            </p>
          )}
        </div>
      )}
      {status && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 text-xs font-medium text-ink-muted">Pareados</h3>
          {status.devices.length === 0 && <p className="text-xs text-ink-faint">Nenhum aparelho pareado.</p>}
          {status.devices.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-3 py-1.5 text-[12.5px]">
              <div className="min-w-0">
                <span className="text-ink">{d.name}</span>
                <span className={d.connected ? 'ml-2 text-2xs text-ok' : 'ml-2 text-2xs text-ink-faint'}>{lastSeenText(d.lastSeen, d.connected)}</span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => void revoke(d.id, d.name)}>
                Revogar
              </Button>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  )
}
