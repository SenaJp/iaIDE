// Rules of the phone client and the "Aparelhos" modal, kept pure because the renderer has no DOM tests.

export const PROMPT_MAX = 20000

export interface QuickKey {
  id: string
  label: string
  bytes: string
}

/** Keys a phone keyboard lacks, in the order the input bar shows them. */
export const QUICK_KEYS: QuickKey[] = [
  { id: 'esc', label: 'Esc', bytes: '\x1b' },
  { id: 'enter', label: 'Enter', bytes: '\r' },
  { id: 'up', label: '↑', bytes: '\x1b[A' },
  { id: 'down', label: '↓', bytes: '\x1b[B' },
  { id: 'tab', label: 'Tab', bytes: '\t' },
  { id: 'shift-tab', label: 'Shift+Tab', bytes: '\x1b[Z' },
  { id: '1', label: '1', bytes: '1' },
  { id: '2', label: '2', bytes: '2' },
  { id: '3', label: '3', bytes: '3' },
  { id: 'ctrl-c', label: 'Ctrl+C', bytes: '\x03' }
]

/** Bytes of a quick key; null for an id the bar does not have (the server writes nothing). */
export function keyBytes(id: string): string | null {
  return QUICK_KEYS.find((k) => k.id === id)?.bytes ?? null
}

/** A bracketed paste keeps line breaks inside the prompt instead of sending it early; Enter sends it. */
export function promptBytes(text: string): string {
  return `\x1b[200~${text}\x1b[201~\r`
}

export function promptCheck(text: string): { ok: boolean; message: string | null } {
  if (text.length > PROMPT_MAX) return { ok: false, message: 'Prompt muito longo' }
  if (!text.trim()) return { ok: false, message: null }
  return { ok: true, message: null }
}

/** iPadOS Safari reports itself as a Mac, so the client also sends `navigator.maxTouchPoints`. */
export function deviceName(userAgent: string, touchPoints: number): 'iPhone' | 'iPad' | 'Aparelho' {
  if (/iPhone/.test(userAgent)) return 'iPhone'
  if (/iPad/.test(userAgent)) return 'iPad'
  if (/Macintosh/.test(userAgent) && touchPoints > 1) return 'iPad'
  return 'Aparelho'
}

export const RECONNECTING = 'Desconectado — reconectando…'
export const UNPAIRED = 'Aparelho não pareado. Escaneie o QR em Aparelhos no iaIDE.'

/** Wait before retry number `attempt` (1-based): 1, 2, 4, 8, 16 s, then every 30 s. */
export function backoffMs(attempt: number): number {
  return Math.min(1000 * 2 ** (attempt - 1), 30000)
}

export interface ConnState {
  phase: 'connecting' | 'online' | 'reconnecting' | 'unpaired'
  /** Failed tries since the last good connection. */
  attempt: number
  /** When to try again; null = do not. */
  retryInMs: number | null
  /** Online again after a drop: reload the list and the open chat. */
  reload: boolean
}

export type ConnEvent = { type: 'open' } | { type: 'close' } | { type: 'unauthorized' }

export const connStart: ConnState = { phase: 'connecting', attempt: 0, retryInMs: null, reload: false }

export function connReducer(s: ConnState, e: ConnEvent): ConnState {
  if (s.phase === 'unpaired') return s
  if (e.type === 'unauthorized') return { phase: 'unpaired', attempt: 0, retryInMs: null, reload: false }
  if (e.type === 'open') return { phase: 'online', attempt: 0, retryInMs: null, reload: s.phase === 'reconnecting' }
  const attempt = s.attempt + 1
  return { phase: 'reconnecting', attempt, retryInMs: backoffMs(attempt), reload: false }
}

export function banner(s: ConnState): string | null {
  return s.phase === 'reconnecting' ? RECONNECTING : null
}
