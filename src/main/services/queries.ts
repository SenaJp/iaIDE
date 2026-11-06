// Read-side queries over the index. Filters are expressed as a list of directory roots (worktree paths).
import fs from 'node:fs'
import path from 'node:path'
import type { Decision, SessionSummary, SubagentSummary, TimelineItem, UsageGroupBy, UsageRow } from '@shared/types'
import type { Db } from '../db'
import { fullItemText, isSlashCommand, safeJson, timelineFrom } from './transcripts/parser'

type Row = Record<string, unknown>

/** SQL condition matching `col` equal to, or nested under, any of `roots`. */
export function underRoots(col: string, roots: string[]): { sql: string; params: string[] } {
  if (!roots.length) return { sql: '0', params: [] }
  const parts: string[] = []
  const params: string[] = []
  for (const r of roots) {
    const root = r.replace(/\/+$/, '')
    parts.push(`(${col} = ? OR substr(${col}, 1, ?) = ?)`)
    params.push(root, String(root.length + 1), root + '/')
  }
  return { sql: `(${parts.join(' OR ')})`, params }
}

const SESSION_COLS = `
  s.id, s.cwd, s.git_branch, s.ai_title, s.first_prompt, s.pr_url, s.cli_cost, s.started_at, s.last_at, s.prompt_count, s.background,
  (SELECT COALESCE(SUM(input),0) FROM usage u WHERE u.session_id = s.id) AS input,
  (SELECT COALESCE(SUM(output),0) FROM usage u WHERE u.session_id = s.id) AS output,
  (SELECT COALESCE(SUM(cw5m + cw1h),0) FROM usage u WHERE u.session_id = s.id) AS cache_write,
  (SELECT COALESCE(SUM(cr),0) FROM usage u WHERE u.session_id = s.id) AS cache_read,
  (SELECT COALESCE(SUM(cost),0) FROM usage u WHERE u.session_id = s.id) AS cost,
  (SELECT GROUP_CONCAT(DISTINCT model) FROM usage u WHERE u.session_id = s.id) AS models,
  (SELECT COUNT(*) FROM tool_calls t WHERE t.session_id = s.id) AS tool_calls,
  (SELECT COUNT(*) FROM subagents a WHERE a.session_id = s.id) AS subagents,
  (SELECT pinned_at FROM chat_meta m WHERE m.session_id = s.id) AS pinned_at,
  (SELECT title FROM chat_meta m WHERE m.session_id = s.id) AS custom_title`

function toSession(r: Row): SessionSummary {
  const first = r.first_prompt as string | null
  // Only slash commands so far (typically the `/clear` that opened it): nothing to describe yet.
  const title = (r.custom_title as string) || (r.ai_title as string) || (first && !isSlashCommand(first) ? first : first ? 'Nova conversa' : 'Sessão sem título')
  return {
    id: r.id as string,
    cwd: (r.cwd as string) ?? '',
    title: title.length > 140 ? title.slice(0, 139) + '…' : title,
    gitBranch: (r.git_branch as string) ?? null,
    models: r.models ? String(r.models).split(',').filter((m) => m !== '<synthetic>') : [],
    startedAt: (r.started_at as number) ?? 0,
    lastAt: (r.last_at as number) ?? 0,
    messageCount: (r.prompt_count as number) ?? 0,
    toolCallCount: (r.tool_calls as number) ?? 0,
    subagentCount: (r.subagents as number) ?? 0,
    input: r.input as number,
    output: r.output as number,
    cacheWrite: r.cache_write as number,
    cacheRead: r.cache_read as number,
    costUsd: r.cost as number,
    cliCostUsd: (r.cli_cost as number) ?? null,
    prUrl: (r.pr_url as string) ?? null,
    pinnedAt: (r.pinned_at as number) ?? null,
    background: r.background === 1
  }
}

export class Queries {
  constructor(private db: Db) {}

  /** `sidebar` leaves out what the user never opened: background sessions and sessions without a prompt. */
  listSessions(roots: string[] | null, limit = 200, pinnedFirst = false, sidebar = false): SessionSummary[] {
    const where = roots ? underRoots('s.cwd', roots) : { sql: '1', params: [] }
    const order = pinnedFirst ? 'pinned_at IS NULL, pinned_at DESC, s.last_at DESC' : 's.last_at DESC'
    const own = sidebar ? ' AND s.background = 0 AND s.prompt_count > 0' : ''
    const rows = this.db
      .prepare(`SELECT ${SESSION_COLS} FROM sessions s WHERE ${where.sql} AND s.last_at IS NOT NULL${own} ORDER BY ${order} LIMIT ?`)
      .all(...where.params, limit) as Row[]
    return rows.map(toSession)
  }

  /** Every indexed session under the roots, including ones with no interaction yet. */
  sessionIdsUnder(roots: string[]): string[] {
    const where = underRoots('s.cwd', roots)
    return (this.db.prepare(`SELECT s.id FROM sessions s WHERE ${where.sql}`).all(...where.params) as { id: string }[]).map((r) => r.id)
  }

  getSession(id: string): SessionSummary | null {
    const r = this.db.prepare(`SELECT ${SESSION_COLS} FROM sessions s WHERE s.id = ?`).get(id) as Row | undefined
    return r ? toSession(r) : null
  }

  setPinned(id: string, pinned: boolean): void {
    this.db
      .prepare('INSERT INTO chat_meta(session_id, pinned_at) VALUES(?, ?) ON CONFLICT(session_id) DO UPDATE SET pinned_at = excluded.pinned_at')
      .run(id, pinned ? Date.now() : null)
  }

  /** Custom chat title; null/blank goes back to the transcript's own title. */
  rename(id: string, title: string | null): void {
    const t = title?.trim() || null
    this.db
      .prepare('INSERT INTO chat_meta(session_id, title) VALUES(?, ?) ON CONFLICT(session_id) DO UPDATE SET title = excluded.title')
      .run(id, t)
  }

  sessionFile(id: string): string | null {
    const r = this.db.prepare('SELECT file_path FROM sessions WHERE id = ?').get(id) as { file_path: string } | undefined
    return r?.file_path ?? null
  }

  /** Unclipped text of a timeline item (the timeline itself clips long texts). */
  itemText(sessionId: string, itemUuid: string, agentId?: string): string | null {
    let file = this.sessionFile(sessionId)
    if (!file) return null
    if (agentId) file = path.join(file.replace(/\.jsonl$/, ''), 'subagents', `agent-${agentId}.jsonl`)
    try {
      return fullItemText(fs.readFileSync(file, 'utf8'), itemUuid)
    } catch {
      return null
    }
  }

  timeline(sessionId: string, agentId?: string): TimelineItem[] {
    let file = this.sessionFile(sessionId)
    if (!file) return []
    if (agentId) file = path.join(file.replace(/\.jsonl$/, ''), 'subagents', `agent-${agentId}.jsonl`)
    let text: string
    try {
      text = fs.readFileSync(file, 'utf8')
    } catch {
      return []
    }
    const names = new Map<string, string>()
    const items: TimelineItem[] = []
    const seen = new Set<string>()
    for (const line of text.split('\n')) {
      if (!line || line.startsWith('{"type":"api-request') || line.startsWith('{"type":"file-history')) continue
      const d = safeJson(line)
      if (!d || (!agentId && d.isSidechain)) continue
      for (const it of timelineFrom(d, names)) {
        if (seen.has(it.uuid)) continue
        seen.add(it.uuid)
        items.push(it)
      }
    }
    // Resolve Agent tool_use -> spawned agent id using the matching tool_result.
    const byUse = new Map(items.filter((i) => i.kind === 'tool_result' && i.agentId).map((i) => [i.toolUseId, i.agentId]))
    for (const it of items) if (it.kind === 'tool_use' && it.toolUseId && byUse.has(it.toolUseId)) it.agentId = byUse.get(it.toolUseId)
    const subs = this.db
      .prepare('SELECT id, parent_tool_use_id FROM subagents WHERE session_id = ? AND parent_tool_use_id IS NOT NULL')
      .all(sessionId) as { id: string; parent_tool_use_id: string }[]
    const subByUse = new Map(subs.map((s) => [s.parent_tool_use_id, s.id]))
    for (const it of items) if (it.kind === 'tool_use' && !it.agentId && it.toolUseId) it.agentId = subByUse.get(it.toolUseId)
    return items.length > 3000 ? items.slice(-3000) : items
  }

  subagents(sessionId: string): SubagentSummary[] {
    const rows = this.db
      .prepare(
        `SELECT a.*,
          (SELECT COALESCE(SUM(input),0) FROM usage u WHERE u.session_id = a.session_id AND u.agent_id = a.id) AS input,
          (SELECT COALESCE(SUM(output),0) FROM usage u WHERE u.session_id = a.session_id AND u.agent_id = a.id) AS output,
          (SELECT COALESCE(SUM(cw5m + cw1h),0) FROM usage u WHERE u.session_id = a.session_id AND u.agent_id = a.id) AS cache_write,
          (SELECT COALESCE(SUM(cr),0) FROM usage u WHERE u.session_id = a.session_id AND u.agent_id = a.id) AS cache_read,
          (SELECT COALESCE(SUM(cost),0) FROM usage u WHERE u.session_id = a.session_id AND u.agent_id = a.id) AS cost,
          (SELECT GROUP_CONCAT(DISTINCT model) FROM usage u WHERE u.session_id = a.session_id AND u.agent_id = a.id) AS models
         FROM subagents a WHERE a.session_id = ? ORDER BY a.started_at`
      )
      .all(sessionId) as Row[]
    const toolRows = this.db
      .prepare('SELECT agent_id, name, COUNT(*) n FROM tool_calls WHERE session_id = ? AND agent_id IS NOT NULL GROUP BY agent_id, name')
      .all(sessionId) as { agent_id: string; name: string; n: number }[]
    const tools = new Map<string, Record<string, number>>()
    for (const t of toolRows) {
      const m = tools.get(t.agent_id) ?? {}
      m[t.name] = t.n
      tools.set(t.agent_id, m)
    }
    return rows.map((r) => {
      const tl = tools.get(r.id as string) ?? {}
      return {
        id: r.id as string,
        sessionId,
        agentType: (r.agent_type as string) || 'agent',
        description: (r.description as string) || '',
        parentToolUseId: (r.parent_tool_use_id as string) ?? null,
        startedAt: (r.started_at as number) ?? 0,
        lastAt: (r.last_at as number) ?? 0,
        toolCallCount: Object.values(tl).reduce((a, b) => a + b, 0),
        tools: tl,
        models: r.models ? String(r.models).split(',') : [],
        input: r.input as number,
        output: r.output as number,
        cacheWrite: r.cache_write as number,
        cacheRead: r.cache_read as number,
        costUsd: r.cost as number
      }
    })
  }

  /**
   * Usage grouped by `groupBy`. For project/worktree grouping, `labelForCwd` maps a session cwd to
   * a {key,label} bucket (or null to drop it).
   */
  usage(
    groupBy: UsageGroupBy,
    roots: string[] | null,
    sinceMs: number | undefined,
    labelForCwd: (cwd: string) => { key: string; label: string } | null
  ): UsageRow[] {
    const where = roots ? underRoots('s.cwd', roots) : { sql: '1', params: [] as string[] }
    const since = sinceMs ?? 0
    const keyExpr =
      groupBy === 'day'
        ? "strftime('%Y-%m-%d', u.ts / 1000, 'unixepoch', 'localtime')"
        : groupBy === 'model'
          ? 'u.model'
          : groupBy === 'session'
            ? 'u.session_id'
            : 's.cwd'
    const rows = this.db
      .prepare(
        `SELECT ${keyExpr} AS k, COALESCE(s.ai_title, s.first_prompt) AS title,
           SUM(u.input) input, SUM(u.output) output, SUM(u.cw5m + u.cw1h) cw, SUM(u.cr) cr, SUM(u.cost) cost, COUNT(*) n
         FROM usage u JOIN sessions s ON s.id = u.session_id
         WHERE u.ts >= ? AND u.model != '<synthetic>' AND ${where.sql}
         GROUP BY k ORDER BY ${groupBy === 'day' ? 'k ASC' : 'cost DESC'}`
      )
      .all(since, ...where.params) as Row[]
    const out = new Map<string, UsageRow>()
    for (const r of rows) {
      let key = String(r.k ?? '')
      let label = key
      if (groupBy === 'session') label = String(r.title ?? key).slice(0, 80)
      if (groupBy === 'project' || groupBy === 'worktree') {
        const b = labelForCwd(key)
        if (!b) continue
        key = b.key
        label = b.label
      }
      const acc = out.get(key) ?? { key, label, input: 0, output: 0, cacheWrite: 0, cacheRead: 0, costUsd: 0, messages: 0 }
      acc.input += r.input as number
      acc.output += r.output as number
      acc.cacheWrite += r.cw as number
      acc.cacheRead += r.cr as number
      acc.costUsd += r.cost as number
      acc.messages += r.n as number
      out.set(key, acc)
    }
    const list = [...out.values()]
    if (groupBy !== 'day') list.sort((a, b) => b.costUsd - a.costUsd)
    return groupBy === 'session' ? list.slice(0, 50) : list
  }

  decisions(roots: string[] | null, sessionId?: string): Decision[] {
    const where = sessionId
      ? { sql: 'd.session_id = ?', params: [sessionId] }
      : roots
        ? underRoots('s.cwd', roots)
        : { sql: '1', params: [] as string[] }
    const rows = this.db
      .prepare(
        `SELECT d.*, s.cwd FROM decisions d LEFT JOIN sessions s ON s.id = d.session_id
         WHERE ${where.sql} ORDER BY d.ts DESC LIMIT 300`
      )
      .all(...where.params) as Row[]
    return rows.map((r) => ({
      id: r.id as string,
      sessionId: r.session_id as string,
      kind: r.kind as Decision['kind'],
      ts: r.ts as number,
      title: r.title as string,
      body: r.body as string,
      status: (r.status as string) ?? null,
      cwd: (r.cwd as string) ?? ''
    }))
  }

  pin(sessionId: string, uuid: string, title: string, body: string): void {
    this.db
      .prepare(
        `INSERT INTO decisions(id, session_id, kind, ts, title, body, status) VALUES(?,?,?,?,?,?,NULL)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, body = excluded.body`
      )
      .run(`pin:${uuid}`, sessionId, 'pinned', Date.now(), title, body)
  }

  unpin(id: string): void {
    this.db.prepare("DELETE FROM decisions WHERE id = ? AND kind = 'pinned'").run(id)
  }
}
