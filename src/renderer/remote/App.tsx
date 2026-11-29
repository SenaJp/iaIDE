import { type ReactNode, useEffect, useState } from 'react'
import { UNPAIRED, banner } from '@shared/remote'
import type { ConnState } from '@shared/remote'
import { Unauthorized, api, conn } from './conn'
import { Pair } from './Pair'
import type { RemoteState } from './types'

/** Paints the Mac's theme tokens, the same CSS variables the desktop uses. */
function applyTheme(ui: Record<string, string>): void {
  for (const [token, value] of Object.entries(ui)) document.documentElement.style.setProperty(`--color-${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value)
}

export function App(): ReactNode {
  const [pairing, setPairing] = useState(location.pathname === '/pair')
  const [connState, setConnState] = useState<ConnState>(conn.state)
  const [state, setState] = useState<RemoteState | null>(null)

  const load = (): void =>
    void api<RemoteState>('/api/state')
      .then((s) => {
        setState(s)
        applyTheme(s.theme.ui)
      })
      .catch((e) => e instanceof Unauthorized && conn.dispatch({ type: 'unauthorized' }))

  useEffect(() => {
    if (pairing) return
    const offState = conn.onState((s) => {
      setConnState(s)
      if (s.reload) load()
    })
    conn.start()
    load()
    return offState
  }, [pairing])

  if (pairing) return <Pair onPaired={() => setPairing(false)} />
  if (connState.phase === 'unpaired')
    return (
      <div className="safe-x safe-top flex h-full items-center justify-center text-center">
        <p className="max-w-80 text-ink-muted">{UNPAIRED}</p>
      </div>
    )
  const strip = banner(connState)
  return (
    <div className="flex h-full flex-col">
      {strip && <div className="safe-x safe-top shrink-0 bg-wait/15 pb-2 text-center text-[13px] text-wait">{strip}</div>}
      <div className="min-h-0 flex-1">{state ? <p className="safe-x safe-top text-ink-muted">Conectado ao Mac.</p> : null}</div>
    </div>
  )
}
