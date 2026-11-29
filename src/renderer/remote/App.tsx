import { type ReactNode, useEffect, useRef, useState } from 'react'
import { UNPAIRED, banner, chatAfterExit } from '@shared/remote'
import type { ConnState } from '@shared/remote'
import type { LiveStatus, PtyInfo } from '@shared/types'
import { Unauthorized, api, conn } from './conn'
import { Chat } from './Chat'
import { InputBar } from './InputBar'
import { List } from './List'
import { NewChat } from './NewChat'
import { Pair } from './Pair'
import { Resume } from './Resume'
import { Terminal } from './Terminal'
import type { RemoteState } from './types'

type Screen = { kind: 'list' } | { kind: 'chat'; ptyId: string } | { kind: 'resume' } | { kind: 'new' }

/** Paints the Mac's theme tokens, the same CSS variables the desktop uses. */
function applyTheme(ui: Record<string, string>): void {
  for (const [token, value] of Object.entries(ui)) document.documentElement.style.setProperty(`--color-${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value)
}

const live = (s: RemoteState, ptyId: string): LiveStatus | undefined => {
  const sessionId = s.ptys.find((p) => p.ptyId === ptyId)?.sessionId
  return sessionId ? s.live[sessionId] : undefined
}

export function App(): ReactNode {
  const [pairing, setPairing] = useState(location.pathname === '/pair')
  const [connState, setConnState] = useState<ConnState>(conn.state)
  const [state, setState] = useState<RemoteState | null>(null)
  const [screen, setScreen] = useState<Screen>({ kind: 'list' })
  const [notice, setNotice] = useState<string | null>(null)
  /** Bumped when the connection comes back: open views fetch again. */
  const [reloadKey, setReloadKey] = useState(0)
  const screenRef = useRef(screen)
  screenRef.current = screen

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
      if (s.reload) {
        load()
        setReloadKey((k) => k + 1)
      }
    })
    const offMsg = conn.onMessage((m) => {
      if (m.t === 'ptys') setState((s) => s && { ...s, ptys: m.ptys })
      else if (m.t === 'live') setState((s) => s && { ...s, live: { ...s.live, [m.status.sessionId]: m.status } })
      else if (m.t === 'exit') {
        const cur = screenRef.current
        const next = chatAfterExit(cur.kind === 'chat' ? cur.ptyId : null, m.ptyId)
        if (next) {
          setScreen({ kind: next.view })
          setNotice(next.notice)
        }
      }
    })
    conn.start()
    load()
    return () => {
      offState()
      offMsg()
    }
  }, [pairing])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  const opened = (pty: PtyInfo): void => {
    setState((s) => s && (s.ptys.some((p) => p.ptyId === pty.ptyId) ? s : { ...s, ptys: [...s.ptys, pty] }))
    setScreen({ kind: 'chat', ptyId: pty.ptyId })
  }
  const toList = (): void => setScreen({ kind: 'list' })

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
      {notice && <div className="safe-x shrink-0 bg-raised py-2 text-center text-[13px] text-ink">{notice}</div>}
      <div className="min-h-0 flex-1">
        {state && screen.kind === 'list' && <List state={state} onOpen={(ptyId) => setScreen({ kind: 'chat', ptyId })} onResume={() => setScreen({ kind: 'resume' })} onNew={() => setScreen({ kind: 'new' })} />}
        {state && screen.kind === 'resume' && <Resume onBack={toList} onOpened={opened} />}
        {state && screen.kind === 'new' && <NewChat state={state} onBack={toList} onOpened={opened} />}
        {state && screen.kind === 'chat' && (
          <Chat
            key={screen.ptyId}
            state={state}
            ptyId={screen.ptyId}
            reloadKey={reloadKey}
            onBack={toList}
            terminal={<Terminal ptyId={screen.ptyId} ansi={state.theme.ansi} />}
            input={<InputBar ptyId={screen.ptyId} status={live(state, screen.ptyId)} />}
          />
        )}
      </div>
    </div>
  )
}
