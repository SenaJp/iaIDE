// Local HTTP endpoint that Claude Code hooks POST to, giving live per-session state.
// Hooks are injected only into sessions launched by iaIDE via `claude --settings <file>`.
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { isQuestionTool } from '@shared/attention'
import type { LiveState, LiveStatus } from '@shared/types'
import { notificationWait, textWait, toolWait, type WaitReason } from '@shared/waitReason'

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
  /** Set on hooks fired inside a subagent (its tools, its `SubagentStop`). */
  agentId: string | null
  /** UserPromptSubmit: what opened the turn; `<task-notification>…` when Claude woke up on its own. */
  prompt: string | null
  /** Stop/SubagentStop: the text that ended the turn. */
  lastMessage: string | null
  /** Stop/SubagentStop: subagents and tasks still in the background, as Claude Code sends them. */
  backgroundTasks: unknown[] | null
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

/** What the session waits for after `ev`; events that change nothing keep the previous reason. */
function waitAfter(ev: HookEvent, prev: WaitReason | null): WaitReason | null {
  if (changesNothing(ev.event, ev.notificationType)) return prev
  switch (ev.event) {
    case 'PreToolUse':
      return toolWait(ev.toolName)
    case 'Notification':
      return notificationWait(ev.message)
    case 'Stop':
      return textWait(ev.lastMessage)
    case 'UserPromptSubmit':
    case 'PostToolUse':
    case 'SessionStart':
    case 'SessionEnd':
      return null
    default:
      return prev
  }
}

const runningIds = (tasks: unknown[] | null): string[] =>
  (Array.isArray(tasks) ? tasks : []).flatMap((t) => {
    const task = t as { id?: unknown; status?: unknown } | null
    return task && typeof task.id === 'string' && task.status === 'running' ? [task.id] : []
  })

/** The claude process ended or started over: its background tasks and unanswered question died with it. */
const restarts = (ev: Pick<HookEvent, 'event' | 'source'>): boolean => ev.event === 'SessionEnd' || (ev.event === 'SessionStart' && ev.source !== 'compact')

/** Background ids after `ev`: each Stop lists them anew; a subagent's own SubagentStop drops it. */
function backgroundAfter(ev: HookEvent, prev: string[]): string[] {
  if (ev.event === 'Stop') return runningIds(ev.backgroundTasks)
  if (restarts(ev)) return []
  if (ev.event === 'SubagentStop' && ev.agentId) return prev.filter((id) => id !== ev.agentId)
  return prev
}

/** `ended` = a Stop came and no new turn opened since; `asked` = what the last Stop asked the user, until the user answers. */
export interface Turn {
  ended: boolean
  asked: WaitReason | null
}

export const NEW_TURN: Turn = { ended: false, asked: null }

/** Prompts of a turn Claude opens itself: a background task finished, or a subagent handed its report back. */
const WOKEN = /^\s*(<task-notification>|<agent-message\b|Another Claude session sent a message:)/

/** A turn Claude opens itself: not the user answering. */
const wokeUp = (ev: Pick<HookEvent, 'event' | 'prompt'>): boolean => ev.event === 'UserPromptSubmit' && WOKEN.test(ev.prompt ?? '')

/** The turn after `ev`, given the status it produced: a Stop ends it; a prompt or a main agent tool call opens one. */
export function turnAfter(ev: Pick<HookEvent, 'event' | 'agentId' | 'prompt' | 'source'>, turn: Turn, status: LiveStatus): Turn {
  if (restarts(ev)) return NEW_TURN
  if (ev.event === 'Stop') return { ended: true, asked: status.state === 'waiting' ? status.wait : null }
  if (ev.event === 'UserPromptSubmit') return { ended: false, asked: wokeUp(ev) ? turn.asked : null }
  if ((ev.event === 'PreToolUse' || ev.event === 'PostToolUse') && !ev.agentId) return { ...turn, ended: false }
  return turn
}

/** The session's live status after `ev`, inside `turn`. */
export function nextStatus(prev: LiveStatus | undefined, ev: HookEvent, turn: Turn, now: number): LiveStatus {
  // A background subagent working after the turn ended is not the turn: what the Stop left stays.
  if (prev && turn.ended && ev.agentId && (ev.event === 'PreToolUse' || ev.event === 'PostToolUse')) return prev
  // These keep the last event and its time too, so a finished turn stays unread.
  const keep = changesNothing(ev.event, ev.notificationType) ? prev : undefined
  // A turn that asks nothing new still waits for what the user has not answered yet.
  const wait = ev.event === 'Stop' ? (textWait(ev.lastMessage) ?? turn.asked) : waitAfter(ev, prev?.wait ?? null)
  return {
    sessionId: ev.sessionId,
    cwd: ev.cwd || prev?.cwd || '',
    state: ev.event === 'Stop' && wait ? 'waiting' : stateFor(ev.event, prev?.state, ev.notificationType, ev.toolName),
    lastEvent: keep?.lastEvent ?? ev.event,
    lastTool: lastToolAfter(ev, prev?.lastTool ?? null),
    at: keep?.at ?? now,
    wait,
    background: backgroundAfter(ev, prev?.background ?? [])
  }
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
  private turns = new Map<string, Turn>()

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
          notificationType: d.notification_type ?? null,
          agentId: d.agent_id ?? null,
          prompt: typeof d.prompt === 'string' ? d.prompt : null,
          lastMessage: typeof d.last_assistant_message === 'string' ? d.last_assistant_message : null,
          backgroundTasks: Array.isArray(d.background_tasks) ? d.background_tasks : null
        }
        if (!ev.sessionId) return
        const turn = this.turns.get(ev.sessionId) ?? NEW_TURN
        const status = nextStatus(this.live.get(ev.sessionId), ev, turn, Date.now())
        this.turns.set(ev.sessionId, turnAfter(ev, turn, status))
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
