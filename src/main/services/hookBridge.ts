// Local HTTP endpoint that Claude Code hooks POST to, giving live per-session state.
// Hooks are injected only into sessions launched by iaIDE via `claude --settings <file>`.
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { isQuestionTool } from '@shared/attention'
import type { LiveState, LiveStatus } from '@shared/types'

const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Notification', 'SubagentStop', 'Stop', 'SessionEnd'] as const

export interface HookEvent {
  ptyId: string | null
  sessionId: string
  cwd: string
  event: string
  toolName: string | null
  message: string | null
  /** SessionStart only: 'startup' | 'resume' | 'clear' | 'compact'. */
  source: string | null
  /** Notification only: e.g. 'permission_prompt', 'idle_prompt'. */
  notificationType: string | null
}

/**
 * Events that change nothing: `idle_prompt` is Claude's reminder after a while idle, repeating a Stop; `SubagentStop`
 * also comes after a Stop, from the forked agent that writes the prompt suggestion, and inside a turn it is running already.
 */
const changesNothing = (event: string, notificationType: string | null | undefined): boolean =>
  (event === 'Notification' && notificationType === 'idle_prompt') || event === 'SubagentStop'

export function stateFor(event: string, prev: LiveState | undefined, notificationType?: string | null, toolName?: string | null): LiveState {
  if (changesNothing(event, notificationType)) return prev ?? 'idle'
  switch (event) {
    case 'PreToolUse':
      // A question or plan approval waits for the user; no `Notification` hook comes for it.
      return isQuestionTool(toolName) ? 'waiting' : 'running'
    case 'UserPromptSubmit':
    case 'PostToolUse':
      return 'running'
    case 'Notification':
      return 'waiting'
    case 'Stop':
    case 'SessionStart':
      return 'idle'
    case 'SessionEnd':
      return 'exited'
    default:
      return prev ?? 'idle'
  }
}

/** Tool shown next to "Rodando"; an answered question clears it, so its English name never shows as work. */
export function lastToolAfter(ev: Pick<HookEvent, 'event' | 'toolName'>, prev: string | null): string | null {
  if (ev.event === 'PreToolUse') return ev.toolName
  return ev.event === 'PostToolUse' && isQuestionTool(ev.toolName) ? null : prev
}

/**
 * Whether an event with another session id moves the tab to that session: only its own claude starting a new
 * chat (/clear) or opening another one (/resume). A child claude inherits IAIDE_PTY_ID and must not take the tab.
 */
export function rebindsTab(ev: Pick<HookEvent, 'event' | 'source'>): boolean {
  return ev.event === 'SessionStart' && (ev.source === 'clear' || ev.source === 'resume')
}

export class HookBridge {
  private server: http.Server | null = null
  private token = randomBytes(16).toString('hex')
  port = 0
  readonly live = new Map<string, LiveStatus>()

  constructor(
    private settingsFile: string,
    private onEvent: (e: HookEvent, status: LiveStatus) => void
  ) {}

  async start(): Promise<void> {
    this.server = http.createServer((req, res) => this.handle(req, res))
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve))
    this.port = (this.server.address() as AddressInfo).port
    this.writeSettings()
  }

  /** The `--settings` JSON passed to claude. Merged by Claude Code on top of user/project settings. */
  writeSettings(): void {
    const url = `http://127.0.0.1:${this.port}/hook?t=${this.token}`
    const command = `curl -s -m 2 -X POST -H 'Content-Type: application/json' -H "X-Iaide-Pty: $IAIDE_PTY_ID" --data-binary @- '${url}' >/dev/null 2>&1 || true`
    const hooks: Record<string, unknown[]> = {}
    for (const ev of EVENTS) {
      const entry: Record<string, unknown> = { hooks: [{ type: 'command', command, timeout: 5 }] }
      if (ev === 'PreToolUse' || ev === 'PostToolUse') entry.matcher = '*'
      hooks[ev] = [entry]
    }
    fs.writeFileSync(this.settingsFile, JSON.stringify({ hooks }, null, 2))
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse): void {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (req.method !== 'POST' || url.pathname !== '/hook' || url.searchParams.get('t') !== this.token) {
      res.writeHead(404).end()
      return
    }
    let body = ''
    req.on('data', (c) => {
      body += c
      if (body.length > 1_000_000) req.destroy()
    })
    req.on('end', () => {
      res.writeHead(204).end()
      try {
        const d = JSON.parse(body)
        const ev: HookEvent = {
          ptyId: (req.headers['x-iaide-pty'] as string) || null,
          sessionId: d.session_id ?? '',
          cwd: d.cwd ?? '',
          event: d.hook_event_name ?? 'unknown',
          toolName: d.tool_name ?? null,
          message: d.message ?? null,
          source: d.source ?? null,
          notificationType: d.notification_type ?? null
        }
        if (!ev.sessionId) return
        const prev = this.live.get(ev.sessionId)
        // These keep the last event and its time too, so a finished turn stays unread.
        const keep = changesNothing(ev.event, ev.notificationType) ? prev : undefined
        const status: LiveStatus = {
          sessionId: ev.sessionId,
          cwd: ev.cwd || prev?.cwd || '',
          state: stateFor(ev.event, prev?.state, ev.notificationType, ev.toolName),
          lastEvent: keep?.lastEvent ?? ev.event,
          lastTool: lastToolAfter(ev, prev?.lastTool ?? null),
          at: keep?.at ?? Date.now()
        }
        this.live.set(ev.sessionId, status)
        this.onEvent(ev, status)
      } catch {
        /* ignore malformed payloads */
      }
    })
  }

  stop(): void {
    this.server?.close()
  }
}
