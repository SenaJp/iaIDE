import { type ConnEvent, type ConnState, connReducer, connStart } from '@shared/remote'
import type { Line, Patch } from '@shared/remoteTerm'
import type { LiveStatus, PtyInfo } from '@shared/types'

export type ServerMsg =
  | { t: 'ptys'; ptys: PtyInfo[] }
  | { t: 'live'; status: LiveStatus }
  | { t: 'index'; sessionIds: string[] }
  | { t: 'exit'; ptyId: string }
  | { t: 'term'; ptyId: string; lines: Line[] }
  | { t: 'patch'; ptyId: string; patch: Patch }

export class Unauthorized extends Error {}

/** JSON request to the Mac with the device cookie; a 401 means this device is not (or no longer) paired. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin', ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  if (res.status === 401) throw new Unauthorized()
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

/** The socket to the Mac, reconnecting by `connReducer`'s schedule until the device is unpaired. */
export class Conn {
  state: ConnState = connStart
  private ws: WebSocket | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private msgs = new Set<(m: ServerMsg) => void>()
  private states = new Set<(s: ConnState) => void>()
  private watching: string | null = null

  private started = false

  /** Once per page: React's StrictMode runs effects twice in dev, and two sockets would double every message. */
  start(): void {
    if (this.started) return
    this.started = true
    this.open()
    // iOS freezes a page in the background and its socket dies quietly: retry as soon as it is back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.state.phase === 'reconnecting') this.retryNow()
    })
  }

  dispatch(e: ConnEvent): void {
    this.state = connReducer(this.state, e)
    for (const cb of this.states) cb(this.state)
    if (e.type === 'close' && this.state.retryInMs !== null) this.timer = setTimeout(() => this.open(), this.state.retryInMs)
  }

  send(m: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m))
  }

  /** The tab whose terminal this page shows; asked again on every (re)connection. */
  watch(ptyId: string | null): void {
    this.watching = ptyId
    this.send(ptyId ? { t: 'watch', ptyId } : { t: 'unwatch' })
  }

  onMessage(cb: (m: ServerMsg) => void): () => void {
    this.msgs.add(cb)
    return () => this.msgs.delete(cb)
  }

  onState(cb: (s: ConnState) => void): () => void {
    this.states.add(cb)
    return () => this.states.delete(cb)
  }

  private retryNow(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.ws) this.open()
  }

  private open(): void {
    this.timer = null
    const ws = new WebSocket(`wss://${location.host}/ws`)
    this.ws = ws
    ws.onopen = () => {
      if (this.watching) this.send({ t: 'watch', ptyId: this.watching })
      this.dispatch({ type: 'open' })
    }
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as ServerMsg
      for (const cb of this.msgs) cb(m)
    }
    ws.onclose = (e) => {
      this.ws = null
      this.dispatch(e.code === 4401 ? { type: 'unauthorized' } : { type: 'close' })
    }
  }
}

export const conn = new Conn()
