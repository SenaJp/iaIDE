// Incremental indexer: tails every transcript file from its last offset and upserts into SQLite.
import fs from 'node:fs'
import path from 'node:path'
import type { PricingTable } from '@shared/types'
import { costOf } from '@shared/pricing'
import { type Db, kvGet, kvSet, tx } from '../../db'
import { type ParsedLine, parseLine, preferPrompt, safeJson } from './parser'

const CHUNK = 8 * 1024 * 1024
/** Bump when parsing changes what gets stored, so existing indexes are rebuilt once. */
const INDEX_VERSION = 3

export interface TranscriptFile {
  path: string
  sessionId: string
  agentId: string | null
  projectDir: string
}

/** Classify a path under the projects root, or null if it is not a transcript. */
export function classifyFile(projectsRoot: string, file: string): TranscriptFile | null {
  const rel = path.relative(projectsRoot, file)
  if (rel.startsWith('..') || !rel.endsWith('.jsonl')) return null
  const parts = rel.split(path.sep)
  if (parts.length === 2) {
    return { path: file, sessionId: path.basename(parts[1], '.jsonl'), agentId: null, projectDir: parts[0] }
  }
  if (parts.length === 4 && parts[2] === 'subagents' && parts[3].startsWith('agent-')) {
    return {
      path: file,
      sessionId: parts[1],
      agentId: path.basename(parts[3], '.jsonl').slice('agent-'.length),
      projectDir: parts[0]
    }
  }
  return null
}

export function listTranscriptFiles(projectsRoot: string): TranscriptFile[] {
  const out: TranscriptFile[] = []
  let dirs: fs.Dirent[]
  try {
    dirs = fs.readdirSync(projectsRoot, { withFileTypes: true })
  } catch {
    return out
  }
  for (const d of dirs) {
    if (!d.isDirectory()) continue
    const dir = path.join(projectsRoot, d.name)
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isFile() && e.name.endsWith('.jsonl')) {
        const f = classifyFile(projectsRoot, p)
        if (f) out.push(f)
      } else if (e.isDirectory()) {
        const sub = path.join(p, 'subagents')
        let subs: string[] = []
        try {
          subs = fs.readdirSync(sub)
        } catch {
          continue
        }
        for (const s of subs) {
          const f = s.endsWith('.jsonl') ? classifyFile(projectsRoot, path.join(sub, s)) : null
          if (f) out.push(f)
        }
      }
    }
  }
  return out
}

/** Cheap pre-filter for line types that never matter to the index (they dominate file size). */
function skippable(line: string): boolean {
  return (
    line.startsWith('{"type":"api-request') ||
    line.startsWith('{"type":"file-history') ||
    line.startsWith('{"type":"queue-operation') ||
    line.includes('},"type":"attachment","uuid"')
  )
}

interface Batch {
  meta: { cwd?: string; gitBranch?: string; first?: number; last?: number; aiTitle?: string; firstPrompt?: string; prUrl?: string; cliCost?: number; background?: boolean }
  prompts: number
  parsed: ParsedLine[]
}

export class Indexer {
  /** Sessions deleted in this run: claude may still append to the transcript while it exits, and that must not bring them back. */
  private forgotten = new Set<string>()

  constructor(
    private db: Db,
    readonly projectsRoot: string,
    private pricing: () => PricingTable
  ) {}

  /** Index new bytes of one file. Returns true if anything changed. */
  indexFile(f: TranscriptFile): boolean {
    if (this.forgotten.has(f.sessionId)) return false
    let st: fs.Stats
    try {
      st = fs.statSync(f.path)
    } catch {
      return false
    }
    const row = this.db.prepare('SELECT size, offset FROM files WHERE path = ?').get(f.path) as
      | { size: number; offset: number }
      | undefined
    let offset = row?.offset ?? 0
    if (st.size < offset) offset = 0 // file rewritten: re-read (all writes are idempotent upserts)
    if (st.size === offset) return false

    const fd = fs.openSync(f.path, 'r')
    const batch: Batch = { meta: {}, prompts: 0, parsed: [] }
    let carry = ''
    let pos = offset
    try {
      while (pos < st.size) {
        const len = Math.min(CHUNK, st.size - pos)
        const buf = Buffer.allocUnsafe(len)
        const n = fs.readSync(fd, buf, 0, len, pos)
        if (n <= 0) break
        pos += n
        const text = carry + buf.subarray(0, n).toString('utf8')
        const lastNl = text.lastIndexOf('\n')
        if (lastNl === -1) {
          carry = text
          continue
        }
        carry = text.slice(lastNl + 1)
        for (const line of text.slice(0, lastNl).split('\n')) this.consume(line, f, batch)
      }
    } finally {
      fs.closeSync(fd)
    }
    // Only advance past complete lines; a partial trailing line is re-read next time.
    const consumed = pos - Buffer.byteLength(carry, 'utf8')
    tx(this.db, () => {
      this.flush(f, batch)
      this.db
        .prepare(
          `INSERT INTO files(path, session_id, agent_id, size, mtime, offset) VALUES(?,?,?,?,?,?)
           ON CONFLICT(path) DO UPDATE SET size=excluded.size, mtime=excluded.mtime, offset=excluded.offset`
        )
        .run(f.path, f.sessionId, f.agentId, st.size, Math.floor(st.mtimeMs), consumed)
    })
    return true
  }

  private consume(line: string, f: TranscriptFile, b: Batch): void {
    if (!line || skippable(line)) return
    const d = safeJson(line)
    if (!d) return
    const p = parseLine(d, f.agentId)
    const m = p.meta
    if (m.cwd) b.meta.cwd = m.cwd
    if (m.gitBranch) b.meta.gitBranch = m.gitBranch
    if (m.ts) {
      b.meta.first = Math.min(b.meta.first ?? m.ts, m.ts)
      b.meta.last = Math.max(b.meta.last ?? m.ts, m.ts)
    }
    if (m.aiTitle) b.meta.aiTitle = m.aiTitle
    b.meta.firstPrompt = preferPrompt(b.meta.firstPrompt, m.firstPrompt) ?? undefined
    if (m.prUrl) b.meta.prUrl = m.prUrl
    if (m.cliCostUsd !== undefined) b.meta.cliCost = m.cliCostUsd
    if (m.background) b.meta.background = true
    if (p.isUserPrompt) b.prompts++
    if (p.usage.length || p.toolCalls.length || p.decisions.length || p.decisionUpdates.length || p.subagentLinks.length) {
      b.parsed.push(p)
    }
  }

  private flush(f: TranscriptFile, b: Batch): void {
    const db = this.db
    const m = b.meta
    if (f.agentId) {
      this.upsertSubagentFile(f, m.first ?? null, m.last ?? null)
    } else {
      db.prepare(
        `INSERT INTO sessions(id, project_dir, file_path, cwd, git_branch, ai_title, first_prompt, pr_url, cli_cost, started_at, last_at, prompt_count, background)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET
           cwd = COALESCE(excluded.cwd, cwd),
           git_branch = COALESCE(excluded.git_branch, git_branch),
           ai_title = COALESCE(excluded.ai_title, ai_title),
           first_prompt = excluded.first_prompt,
           pr_url = COALESCE(excluded.pr_url, pr_url),
           cli_cost = COALESCE(excluded.cli_cost, cli_cost),
           started_at = MIN(COALESCE(started_at, excluded.started_at), COALESCE(excluded.started_at, started_at)),
           last_at = MAX(COALESCE(last_at, 0), COALESCE(excluded.last_at, 0)),
           prompt_count = prompt_count + excluded.prompt_count,
           background = MAX(background, excluded.background)`
      ).run(
        f.sessionId,
        f.projectDir,
        f.path,
        m.cwd ?? null,
        m.gitBranch ?? null,
        m.aiTitle ?? null,
        preferPrompt(
          (db.prepare('SELECT first_prompt FROM sessions WHERE id = ?').get(f.sessionId) as { first_prompt: string | null } | undefined)?.first_prompt,
          m.firstPrompt
        ),
        m.prUrl ?? null,
        m.cliCost ?? null,
        m.first ?? null,
        m.last ?? null,
        b.prompts,
        m.background ? 1 : 0
      )
    }
    if (!b.parsed.length) return
    const table = this.pricing()
    const insUsage = db.prepare(
      `INSERT OR REPLACE INTO usage(message_id, session_id, agent_id, ts, model, input, output, cw5m, cw1h, cr, cost)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`
    )
    const insTool = db.prepare('INSERT OR IGNORE INTO tool_calls(id, session_id, agent_id, ts, name) VALUES(?,?,?,?,?)')
    const insDecision = db.prepare(
      `INSERT INTO decisions(id, session_id, kind, ts, title, body, status) VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, body=CASE WHEN status='answered' THEN body ELSE excluded.body END`
    )
    const updDecision = db.prepare(
      `UPDATE decisions SET status = ?, body = CASE WHEN ? IS NULL THEN body ELSE body || char(10) || char(10) || '---' || char(10) || ? END
       WHERE id = ? AND kind != 'pinned' AND (status IS NULL OR status = 'pending')`
    )
    const linkSub = db.prepare(
      `INSERT INTO subagents(id, session_id, agent_type, description, parent_tool_use_id) VALUES(?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
         parent_tool_use_id = COALESCE(parent_tool_use_id, excluded.parent_tool_use_id),
         description = COALESCE(NULLIF(description, ''), excluded.description),
         agent_type = COALESCE(NULLIF(agent_type, ''), excluded.agent_type)`
    )
    for (const p of b.parsed) {
      for (const u of p.usage) {
        insUsage.run(
          u.messageId,
          f.sessionId,
          u.agentId,
          u.ts,
          u.model,
          u.input,
          u.output,
          u.cacheWrite5m,
          u.cacheWrite1h,
          u.cacheRead,
          costOf(u.model, u, table)
        )
      }
      for (const t of p.toolCalls) insTool.run(t.id, f.sessionId, t.agentId, t.ts, t.name)
      for (const d of p.decisions) insDecision.run(d.id, f.sessionId, d.kind, d.ts, d.title, d.body, d.status)
      for (const u of p.decisionUpdates) updDecision.run(u.status, u.body ?? null, u.body ?? null, u.id)
      for (const l of p.subagentLinks) {
        if (l.agentId) linkSub.run(l.agentId, f.sessionId, l.agentType, l.description, l.toolUseId)
      }
    }
  }

  private upsertSubagentFile(f: TranscriptFile, first: number | null, last: number | null): void {
    let meta: { agentType?: string; description?: string; toolUseId?: string } = {}
    try {
      meta = JSON.parse(fs.readFileSync(f.path.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
    } catch {
      /* meta is optional */
    }
    this.db
      .prepare(
        `INSERT INTO subagents(id, session_id, agent_type, description, parent_tool_use_id, started_at, last_at)
         VALUES(?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET
           agent_type = COALESCE(excluded.agent_type, agent_type),
           description = COALESCE(excluded.description, description),
           parent_tool_use_id = COALESCE(excluded.parent_tool_use_id, parent_tool_use_id),
           started_at = MIN(COALESCE(started_at, excluded.started_at), COALESCE(excluded.started_at, started_at)),
           last_at = MAX(COALESCE(last_at, 0), COALESCE(excluded.last_at, 0))`
      )
      .run(f.agentId, f.sessionId, meta.agentType ?? null, meta.description ?? null, meta.toolUseId ?? null, first, last)
  }

  /** Recompute stored costs after a pricing change. */
  repriceAll(): void {
    const table = this.pricing()
    const rows = this.db.prepare('SELECT DISTINCT model FROM usage').all() as { model: string }[]
    const upd = this.db.prepare(
      'UPDATE usage SET cost = (input * ? + output * ? + cw5m * ? + cw1h * ? + cr * ?) / 1000000.0 WHERE model = ?'
    )
    tx(this.db, () => {
      for (const { model } of rows) {
        const one = (k: 'input' | 'output' | 'cacheWrite5m' | 'cacheWrite1h' | 'cacheRead'): number =>
          costOf(model, { input: 0, output: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, [k]: 1_000_000 }, table)
        upd.run(one('input'), one('output'), one('cacheWrite5m'), one('cacheWrite1h'), one('cacheRead'), model)
      }
    })
  }

  /** Rebuild from scratch if the stored index predates INDEX_VERSION. Returns true when it reset. */
  ensureVersion(): boolean {
    if (kvGet<number>(this.db, 'indexVersion') === INDEX_VERSION) return false
    this.resetAll()
    kvSet(this.db, 'indexVersion', INDEX_VERSION)
    return true
  }

  /** Drop everything indexed for one session (its transcript was deleted). */
  forget(sessionId: string): void {
    this.forgotten.add(sessionId)
    tx(this.db, () => {
      for (const t of ['files', 'usage', 'tool_calls', 'subagents', 'decisions', 'chat_meta']) {
        this.db.prepare(`DELETE FROM ${t} WHERE session_id = ?`).run(sessionId)
      }
      this.db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId)
    })
  }

  resetAll(): void {
    this.forgotten.clear()
    tx(this.db, () => {
      for (const t of ['files', 'sessions', 'usage', 'tool_calls', 'subagents']) this.db.exec(`DELETE FROM ${t}`)
      this.db.exec("DELETE FROM decisions WHERE kind != 'pinned'")
    })
  }
}
