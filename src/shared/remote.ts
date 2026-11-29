// Rules of the phone client and the "Aparelhos" modal, kept pure because the renderer has no DOM tests.
import { inside } from './attention'
import { sortProjects } from './projects'
import type { LiveStatus, Project, PtyInfo, SessionSummary, TimelineItem, Worktree } from './types'
import { type LiveLabel, liveLabel } from './waitReason'

export const HTTPS_PORT = 47100
export const HTTP_PORT = 47101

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
  // Characters, not UTF-16 units: the same count as the scheduled tasks' prompt (an emoji is one).
  if ([...text].length > PROMPT_MAX) return { ok: false, message: 'Prompt muito longo' }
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

/** The phone's reading of a socket close: 4401 = this device is not paired (revoked); anything else is a drop. */
export function closeEvent(code: number): ConnEvent {
  return code === 4401 ? { type: 'unauthorized' } : { type: 'close' }
}

export function banner(s: ConnState): string | null {
  return s.phase === 'reconnecting' ? RECONNECTING : null
}

export const PAIR_EXPIRED = 'QR expirado. Escaneie o QR de novo no iaIDE.'
export const CHAT_CLOSED = 'Chat encerrado no Mac'
export const EMPTY_TABS = 'Nenhum chat aberto no Mac.'
export const portBusy = (port: number): string => `Porta ${port} em uso`

export const setupUrl = (ip: string): string => `http://${ip}:${HTTP_PORT}/`
/** The token rides in the fragment: the browser never sends it in a request line. */
export const pairUrl = (ip: string, token: string): string => `https://${ip}:${HTTPS_PORT}/pair#t=${token}`

export type ModalView =
  | { kind: 'off'; text: string; action: string; error: string | null }
  | { kind: 'offline'; text: string }
  | {
      kind: 'on'
      address: string
      /** Addresses to pick from; null when there is only one. */
      selector: string[] | null
      setup: { label: string; url: string }
      pair: { label: string; url: string }
      fingerprint: string | null
    }

export function modalView(o: { enabled: boolean; error: string | null; addresses: string[]; chosen: string | null; token: string | null; fingerprint: string | null }): ModalView {
  if (!o.enabled) return { kind: 'off', text: 'Acesso remoto desligado', action: 'Abrir Preferências', error: o.error }
  if (!o.addresses.length) return { kind: 'offline', text: 'Mac sem rede. Conecte a uma rede Wi-Fi ou VPN.' }
  const address = o.chosen && o.addresses.includes(o.chosen) ? o.chosen : o.addresses[0]
  return {
    kind: 'on',
    address,
    selector: o.addresses.length > 1 ? o.addresses : null,
    setup: { label: '1. Instalar certificado', url: setupUrl(address) },
    pair: { label: '2. Parear', url: pairUrl(address, o.token ?? '') },
    fingerprint: o.fingerprint
  }
}

const two = (n: number): string => String(n).padStart(2, '0')

export function lastSeenText(lastSeen: number | null, connected: boolean): string {
  if (connected) return 'Conectado agora'
  if (lastSeen === null) return 'Nunca conectado'
  const d = new Date(lastSeen)
  return `Último acesso ${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`
}

export const revokeConfirm = (name: string): string => `Revogar ${name}? Ele precisará escanear o QR de novo.`

export interface PhoneTab {
  ptyId: string
  sessionId: string | null
  title: string
  status: LiveLabel | null
}

export interface TabGroup {
  project: string
  tabs: PhoneTab[]
}

/**
 * Chat tabs open on the Mac, by project in sidebar order; a tab outside every project goes to "Outros".
 * The status leaves out "Nova resposta": unread is what the Mac's screen has seen, not the chat's state.
 */
export function groupTabs(ptys: PtyInfo[], projects: Project[], worktrees: Record<string, Worktree[]>, live: Record<string, LiveStatus>): TabGroup[] {
  const groups = new Map<string, PhoneTab[]>()
  const ordered = sortProjects(projects)
  for (const p of ptys) {
    if (p.mode === 'shell') continue
    const owner = ordered.find((pr) => inside(p.cwd, [pr.repoPath, ...(worktrees[pr.id] ?? []).map((w) => w.path)]))
    const key = owner?.name ?? 'Outros'
    const tab = { ptyId: p.ptyId, sessionId: p.sessionId, title: p.title, status: p.sessionId ? liveLabel(live[p.sessionId]) : null }
    groups.set(key, [...(groups.get(key) ?? []), tab])
  }
  const names = [...ordered.map((p) => p.name), 'Outros']
  return names.filter((n) => groups.has(n)).map((project) => ({ project, tabs: groups.get(project)! }))
}

export interface ConvItem {
  uuid: string
  kind: 'user' | 'assistant' | 'tool'
  text: string
}

/** What the Conversa tab shows: thinking, tool results and system lines stay in the Terminal tab. */
export function conversationItems(items: TimelineItem[]): ConvItem[] {
  const out: ConvItem[] = []
  for (const it of items) {
    if (it.kind === 'user' || it.kind === 'assistant') out.push({ uuid: it.uuid, kind: it.kind, text: it.text })
    else if (it.kind === 'tool_use') out.push({ uuid: it.uuid, kind: 'tool', text: `${it.toolName ?? 'Ferramenta'}: ${it.text}` })
  }
  return out
}

/** Strip above the quick keys while the chat waits for the user: the Mac's own wait text. */
export function waitStrip(status: LiveStatus | undefined): string | null {
  return status?.state === 'waiting' ? liveLabel(status)!.text : null
}

export function chatAfterExit(openPtyId: string | null, exitedPtyId: string): { view: 'list'; notice: string } | null {
  return openPtyId !== null && openPtyId === exitedPtyId ? { view: 'list', notice: CHAT_CLOSED } : null
}

export function recentToResume(sessions: SessionSummary[], openSessionIds: string[], limit = 20): SessionSummary[] {
  const open = new Set(openSessionIds)
  return sessions
    .filter((s) => !s.background && !open.has(s.id))
    .sort((a, b) => b.lastAt - a.lastAt)
    .slice(0, limit)
}

/** Tabs focused per folder after a device opened `pty`: a folder that already shows a tab keeps it. */
export function activeAfterRemoteOpen(activePty: Record<string, string | null>, pty: PtyInfo): Record<string, string | null> {
  return activePty[pty.cwd] ? activePty : { ...activePty, [pty.cwd]: pty.ptyId }
}
