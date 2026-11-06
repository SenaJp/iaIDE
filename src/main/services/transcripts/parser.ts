// Pure parsing of Claude Code transcript lines (~/.claude/projects/<dir>/<session>.jsonl).
// No Electron / DB imports here so it can be unit tested against real fixtures.
import type { DecisionKind, TimelineItem } from '@shared/types'
import type { UsageTokens } from '@shared/pricing'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any

export interface UsageRecord extends UsageTokens {
  messageId: string
  ts: number
  model: string
  agentId: string | null
}

export interface ToolCallRecord {
  id: string
  ts: number
  name: string
  agentId: string | null
}

export interface DecisionRecord {
  /** tool_use id (or synthetic id) so later results can update it. */
  id: string
  kind: DecisionKind
  ts: number
  title: string
  body: string
  status: string | null
}

export interface DecisionUpdate {
  id: string
  status: string
  body?: string
}

export interface SubagentLink {
  toolUseId: string
  agentId: string | null
  description: string
  agentType: string
}

export interface SessionMetaPatch {
  cwd?: string
  gitBranch?: string
  ts?: number
  aiTitle?: string
  firstPrompt?: string
  prUrl?: string
  cliCostUsd?: number
  /** A background session Claude Code started on its own (`sessionKind: "bg"`). */
  background?: boolean
}

export interface ParsedLine {
  meta: SessionMetaPatch
  usage: UsageRecord[]
  toolCalls: ToolCallRecord[]
  decisions: DecisionRecord[]
  decisionUpdates: DecisionUpdate[]
  subagentLinks: SubagentLink[]
  isUserPrompt: boolean
}

const DECISION_TOOLS = new Set(['ExitPlanMode', 'AskUserQuestion'])
const AGENT_TOOLS = new Set(['Agent', 'Task'])

export function emptyParsed(): ParsedLine {
  return {
    meta: {},
    usage: [],
    toolCalls: [],
    decisions: [],
    decisionUpdates: [],
    subagentLinks: [],
    isUserPrompt: false
  }
}

export function safeJson(line: string): Json | null {
  if (!line || line[0] !== '{') return null
  try {
    return JSON.parse(line)
  } catch {
    return null
  }
}

function tsOf(d: Json): number {
  const t = d?.timestamp ? Date.parse(d.timestamp) : NaN
  return Number.isFinite(t) ? t : 0
}

export function usageFrom(u: Json): UsageTokens {
  const cc = u?.cache_creation
  const total = u?.cache_creation_input_tokens ?? 0
  const w1h = cc?.ephemeral_1h_input_tokens ?? 0
  const w5m = cc ? (cc.ephemeral_5m_input_tokens ?? 0) : total
  return {
    input: u?.input_tokens ?? 0,
    output: u?.output_tokens ?? 0,
    cacheWrite5m: w5m + Math.max(0, total - w5m - w1h),
    cacheWrite1h: w1h,
    cacheRead: u?.cache_read_input_tokens ?? 0
  }
}

/** Text of a tool_result content (string | blocks[]). */
export function resultText(content: Json): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((c) => (c?.type === 'text' ? c.text : c?.type === 'image' ? '[image]' : ''))
      .filter(Boolean)
      .join('\n')
  }
  return ''
}

/** Strip harness wrappers from user prompts; returns '' for pure meta content. */
export function cleanUserText(text: string): string {
  const args = text.match(/<command-args>([\s\S]*?)<\/command-args>/)
  const name = text.match(/<command-name>([\s\S]*?)<\/command-name>/)
  if (name) return `${name[1].trim()} ${args ? args[1].trim() : ''}`.trim()
  return text
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/<local-command-(stdout|stderr|caveat)>[\s\S]*?<\/local-command-\1>/g, '')
    .replace(/<\/?(pasted_content|command-message)[^>]*>/g, '')
    .trim()
}

/** A slash command as `cleanUserText` renders it (`/clear`, `/review 42`); a path like `/Users/x` is not one. */
export function isSlashCommand(text: string): boolean {
  return /^\/[\w:-]+(\s|$)/.test(text)
}

/** Keep the first real prompt as fallback title; a slash command (e.g. the `/clear` opening a fresh chat) only until one arrives. */
export function preferPrompt(current: string | null | undefined, next: string | null | undefined): string | null {
  if (!next) return current ?? null
  if (!current || (isSlashCommand(current) && !isSlashCommand(next))) return next
  return current
}

export function userPromptText(d: Json): string | null {
  if (d?.type !== 'user' || d.isMeta || d.isCompactSummary || d.isVisibleInTranscriptOnly) return null
  const c = d.message?.content
  let raw = ''
  if (typeof c === 'string') raw = c
  else if (Array.isArray(c)) {
    if (c.some((b: Json) => b?.type === 'tool_result')) return null
    raw = c.filter((b: Json) => b?.type === 'text').map((b: Json) => b.text).join('\n')
  }
  const text = cleanUserText(raw)
  return text || null
}

function firstLine(s: string, max = 120): string {
  const line = s.split('\n').find((l) => l.trim()) ?? ''
  const clean = line.replace(/^#+\s*/, '').trim()
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean
}

function commitMessage(cmd: string): string | null {
  if (!/\bgit\b[^|;&]*\bcommit\b/.test(cmd)) return null
  const heredoc = cmd.match(/<<'?EOF'?\n([\s\S]*?)\nEOF/)
  if (heredoc) return heredoc[1].trim()
  const m = cmd.match(/-m\s+(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/)
  return m ? (m[1] ?? m[2]).replace(/\\"/g, '"') : 'git commit'
}

function questionBody(input: Json): { title: string; body: string } {
  const qs: Json[] = Array.isArray(input?.questions) ? input.questions : []
  const title = qs.map((q) => q.header || q.question).filter(Boolean).join(' · ') || 'Pergunta'
  const body = qs
    .map((q) => `**${q.question}**\n` + (q.options ?? []).map((o: Json) => `- ${o.label}: ${o.description ?? ''}`).join('\n'))
    .join('\n\n')
  return { title: firstLine(title), body }
}

/**
 * Parse one transcript line into indexable records.
 * `agentId` is set when parsing a subagent file (lines also carry `agentId`).
 */
export function parseLine(d: Json, fileAgentId: string | null = null): ParsedLine {
  const out = emptyParsed()
  if (!d || typeof d !== 'object') return out
  const ts = tsOf(d)
  const agentId: string | null = fileAgentId ?? d.agentId ?? null

  if (d.cwd && !agentId) out.meta.cwd = d.cwd
  if (d.gitBranch && !agentId) out.meta.gitBranch = d.gitBranch
  if (d.sessionKind === 'bg' && !agentId) out.meta.background = true
  if (ts) out.meta.ts = ts

  switch (d.type) {
    case 'ai-title':
    case 'custom-title':
      if (d.aiTitle || d.customTitle) out.meta.aiTitle = d.customTitle ?? d.aiTitle
      return out
    case 'summary':
      if (d.summary) out.meta.aiTitle = d.summary
      return out
    case 'pr-link':
      if (d.prUrl) {
        out.meta.prUrl = d.prUrl
        out.decisions.push({
          id: `pr:${d.prUrl}`,
          kind: 'pr',
          ts,
          title: `PR #${d.prNumber ?? ''} ${d.prRepository ?? ''}`.trim(),
          body: d.prUrl,
          status: 'opened'
        })
      }
      return out
    case 'cost-state':
      if (typeof d.totalCostUSD === 'number') out.meta.cliCostUsd = d.totalCostUSD
      return out
  }

  if (d.type === 'assistant') {
    const m = d.message
    if (!m || m.model === '<synthetic>') return out
    if (m.id && m.usage) {
      out.usage.push({ messageId: m.id, ts, model: m.model ?? 'unknown', agentId, ...usageFrom(m.usage) })
    }
    for (const c of Array.isArray(m.content) ? m.content : []) {
      if (c?.type !== 'tool_use') continue
      out.toolCalls.push({ id: c.id, ts, name: c.name, agentId })
      if (agentId) continue // decisions only from the main thread
      if (c.name === 'ExitPlanMode' && c.input?.plan) {
        out.decisions.push({ id: c.id, kind: 'plan', ts, title: firstLine(c.input.plan), body: c.input.plan, status: 'pending' })
      } else if (c.name === 'AskUserQuestion') {
        const q = questionBody(c.input)
        out.decisions.push({ id: c.id, kind: 'question', ts, ...q, status: 'pending' })
      } else if (c.name === 'Bash' && typeof c.input?.command === 'string') {
        const msg = commitMessage(c.input.command)
        if (msg) out.decisions.push({ id: c.id, kind: 'commit', ts, title: firstLine(msg), body: msg, status: 'pending' })
      }
      if (AGENT_TOOLS.has(c.name)) {
        out.subagentLinks.push({
          toolUseId: c.id,
          agentId: null,
          description: c.input?.description ?? '',
          agentType: c.input?.subagent_type ?? 'general-purpose'
        })
      }
    }
    return out
  }

  if (d.type === 'user') {
    const prompt = userPromptText(d)
    if (prompt && !agentId) {
      out.isUserPrompt = true
      out.meta.firstPrompt = prompt
    }
    const content = d.message?.content
    if (!Array.isArray(content) || agentId) return out
    for (const c of content) {
      if (c?.type !== 'tool_result') continue
      const text = resultText(c.content)
      const tur = d.toolUseResult
      if (tur && typeof tur === 'object' && tur.agentId && c.tool_use_id) {
        out.subagentLinks.push({
          toolUseId: c.tool_use_id,
          agentId: tur.agentId,
          description: tur.description ?? '',
          agentType: tur.agentType ?? ''
        })
      }
      // Status updates are applied only if a decision with this id exists.
      const isError = c.is_error === true
      let status: string
      if (/approved your plan/i.test(text)) status = 'approved'
      else if (/user (has )?answered/i.test(text)) status = 'answered'
      else if (isError || /rejected|doesn't want to proceed|declined/i.test(text)) status = 'rejected'
      else status = 'done'
      const upd: DecisionUpdate = { id: c.tool_use_id, status }
      if (status === 'answered') upd.body = text
      out.decisionUpdates.push(upd)
    }
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Timeline (on-demand, not indexed)                                   */
/* ------------------------------------------------------------------ */

const MAX_TEXT = 4000

function clip(s: string, n = MAX_TEXT): string {
  return s.length > n ? s.slice(0, n) + `\n… (${s.length - n} chars omitidos)` : s
}

export function summarizeToolInput(name: string, input: Json): string {
  if (!input || typeof input !== 'object') return ''
  switch (name) {
    case 'Bash':
      return input.command ?? ''
    case 'Read':
    case 'Write':
    case 'Edit':
    case 'NotebookEdit':
      return input.file_path ?? input.notebook_path ?? ''
    case 'Grep':
    case 'Glob':
      return `${input.pattern ?? ''}${input.path ? `  in ${input.path}` : ''}`
    case 'Agent':
    case 'Task':
      return `[${input.subagent_type ?? 'agent'}] ${input.description ?? ''}`
    case 'WebFetch':
      return input.url ?? ''
    case 'WebSearch':
      return input.query ?? ''
    case 'Skill':
      return input.skill ?? ''
    case 'ExitPlanMode':
      return input.plan ?? ''
  }
  return clip(JSON.stringify(input), 600)
}

/** `full` keeps texts whole (for copying); the timeline view clips them. */
export function timelineFrom(d: Json, toolNames: Map<string, string>, full = false): TimelineItem[] {
  const cut = (t: string, n?: number): string => (full ? t : clip(t, n))
  const items: TimelineItem[] = []
  if (!d || typeof d !== 'object') return items
  const ts = tsOf(d)
  const uuid: string = d.uuid ?? `${d.type}:${ts}`
  if (d.type === 'assistant' && d.message && d.message.model !== '<synthetic>') {
    const m = d.message
    const blocks = Array.isArray(m.content) ? m.content : []
    blocks.forEach((c: Json, i: number) => {
      const base = { uuid: `${uuid}:${i}`, ts, model: m.model }
      if (c.type === 'text' && c.text?.trim()) items.push({ ...base, kind: 'assistant', text: cut(c.text) })
      else if (c.type === 'thinking' && c.thinking?.trim()) items.push({ ...base, kind: 'thinking', text: cut(c.thinking) })
      else if (c.type === 'tool_use') {
        toolNames.set(c.id, c.name)
        items.push({ ...base, kind: 'tool_use', toolName: c.name, toolUseId: c.id, text: cut(summarizeToolInput(c.name, c.input)) })
      }
    })
    if (items.length && m.usage) {
      const u = usageFrom(m.usage)
      items[items.length - 1].usage = { input: u.input, output: u.output, cacheWrite: u.cacheWrite5m + u.cacheWrite1h, cacheRead: u.cacheRead }
    }
    return items
  }
  if (d.type === 'user') {
    const prompt = userPromptText(d)
    if (prompt) {
      items.push({ uuid, kind: 'user', ts, text: cut(prompt) })
      return items
    }
    const content = Array.isArray(d.message?.content) ? d.message.content : []
    content.forEach((c: Json, i: number) => {
      if (c?.type !== 'tool_result') return
      const tur = d.toolUseResult
      items.push({
        uuid: `${uuid}:${i}`,
        kind: 'tool_result',
        ts,
        toolUseId: c.tool_use_id,
        toolName: toolNames.get(c.tool_use_id),
        isError: c.is_error === true,
        text: cut(resultText(c.content), 2000),
        agentId: tur && typeof tur === 'object' && tur.agentId ? tur.agentId : undefined
      })
    })
    return items
  }
  if (d.type === 'system' && d.subtype === 'compact_boundary') {
    items.push({ uuid, kind: 'system', ts, text: 'Contexto compactado' })
  }
  return items
}

/** Unclipped text of one timeline item (by its uuid) from a transcript's JSONL, or null when absent. */
export function fullItemText(jsonl: string, itemUuid: string): string | null {
  const lineUuid = itemUuid.replace(/:\d+$/, '')
  for (const line of jsonl.split('\n')) {
    if (!line.includes(lineUuid)) continue
    const d = safeJson(line)
    if (!d) continue
    const hit = timelineFrom(d, new Map(), true).find((it) => it.uuid === itemUuid)
    if (hit) return hit.text
  }
  return null
}
