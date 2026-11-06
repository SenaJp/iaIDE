import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_PRICING, costOf, normalizeModel } from '@shared/pricing'
import { openDb, type Db } from '../src/main/db'
import { Queries } from '../src/main/services/queries'
import { Indexer, classifyFile, listTranscriptFiles } from '../src/main/services/transcripts/indexer'
import { cleanUserText, parseLine } from '../src/main/services/transcripts/parser'

const FIXTURE = path.join(__dirname, 'fixtures', 'projects')

let tmp: string
let root: string
let db: Db

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-test-'))
  root = path.join(tmp, 'projects')
  fs.cpSync(FIXTURE, root, { recursive: true })
  db = openDb(path.join(tmp, 'index.db'))
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

function indexAll(): Indexer {
  const ix = new Indexer(db, root, () => DEFAULT_PRICING)
  for (const f of listTranscriptFiles(root)) ix.indexFile(f)
  return ix
}

describe('pricing', () => {
  it('normalizes provider prefixes and suffixes', () => {
    expect(normalizeModel('us.anthropic.claude-opus-4-5-20251101-v1:0')).toBe('claude-opus-4-5')
    expect(normalizeModel('claude-opus-5-5[1m]')).toBe('claude-opus-5-5')
  })

  it('matches a real CLI cost-state for Opus 5.5 with 1h cache writes', () => {
    // Numbers from a real `cost-state` line: totalCostUSD 11.0808106 for claude-opus-5-5.
    const c = costOf(
      'claude-opus-5-5',
      { input: 546, output: 93413, cacheWrite5m: 0, cacheWrite1h: 605143, cacheRead: 21846113 },
      DEFAULT_PRICING
    )
    expect(c).toBeCloseTo(11.0808106, 4)
  })
})

describe('parser', () => {
  it('strips command wrappers from prompts', () => {
    expect(cleanUserText('<command-name>/foo</command-name>\n<command-args>bar baz</command-args>')).toBe('/foo bar baz')
    expect(cleanUserText('<system-reminder>x</system-reminder>')).toBe('')
  })

  it('detects commits in Bash tool uses', () => {
    const p = parseLine({
      type: 'assistant',
      timestamp: '2026-10-20T10:00:00Z',
      message: { id: 'm', model: 'claude-opus-5-5', content: [{ type: 'tool_use', id: 't', name: 'Bash', input: { command: "git commit -m 'fix: x'" } }] }
    })
    expect(p.decisions[0]).toMatchObject({ kind: 'commit', title: 'fix: x' })
  })
})

describe('indexer', () => {
  it('classifies main and subagent files', () => {
    expect(classifyFile(root, path.join(root, '-tmp-demo', 's1.jsonl'))).toMatchObject({ sessionId: 's1', agentId: null })
    expect(classifyFile(root, path.join(root, '-tmp-demo', 's1', 'subagents', 'agent-ag1.jsonl'))).toMatchObject({
      sessionId: 's1',
      agentId: 'ag1'
    })
    expect(classifyFile(root, path.join(root, '-tmp-demo', 's1', 'subagents', 'agent-ag1.meta.json'))).toBeNull()
  })

  it('aggregates tokens with message-id dedupe, including subagents', () => {
    indexAll()
    const q = new Queries(db)
    const s = q.getSession('s1')!
    expect(s.title).toBe('Login com OAuth')
    expect(s.cwd).toBe('/tmp/demo')
    expect(s.input).toBe(16 + 1000)
    expect(s.output).toBe(270 + 200)
    expect(s.cacheWrite).toBe(1000)
    expect(s.cacheRead).toBe(26000)
    expect(s.costUsd).toBeCloseTo(0.018664 + 0.0002, 9)
    expect(s.cliCostUsd).toBe(0.1234)
    expect(s.prUrl).toBe('https://github.com/acme/demo/pull/7')
    expect(s.messageCount).toBe(1)
    expect(s.subagentCount).toBe(1)
  })

  it('extracts decisions with resolved statuses', () => {
    indexAll()
    const ds = new Queries(db).decisions(null, 's1')
    const byKind = Object.fromEntries(ds.map((d) => [d.kind, d]))
    expect(byKind.plan).toMatchObject({ title: 'Plano de login', status: 'approved' })
    expect(byKind.question.status).toBe('answered')
    expect(byKind.question.body).toContain('OAuth')
    expect(byKind.commit).toMatchObject({ title: 'feat: login via OAuth', status: 'done' })
    expect(byKind.pr.body).toBe('https://github.com/acme/demo/pull/7')
  })

  it('links subagents to the spawning tool use with their own usage', () => {
    indexAll()
    const [a] = new Queries(db).subagents('s1')
    expect(a).toMatchObject({ id: 'ag1', agentType: 'Explore', description: 'Explorar auth', parentToolUseId: 'toolu_agent' })
    expect(a.input).toBe(1000)
    expect(a.tools).toEqual({ Grep: 1 })
  })

  it('is incremental and idempotent', () => {
    const ix = indexAll()
    const file = path.join(root, '-tmp-demo', 's1.jsonl')
    const f = classifyFile(root, file)!
    expect(ix.indexFile(f)).toBe(false)
    // Append a partial line: must not be consumed until completed.
    const line = JSON.stringify({
      type: 'assistant',
      uuid: 'a9',
      timestamp: '2026-10-20T11:00:00Z',
      message: { id: 'msg_9', model: 'claude-opus-5-5', content: [], usage: { input_tokens: 5, output_tokens: 5 } }
    })
    fs.appendFileSync(file, line.slice(0, 20))
    ix.indexFile(f)
    expect(new Queries(db).getSession('s1')!.input).toBe(1016)
    fs.appendFileSync(file, line.slice(20) + '\n')
    ix.indexFile(f)
    expect(new Queries(db).getSession('s1')!.input).toBe(1021)
  })

  it('filters sessions by worktree root', () => {
    indexAll()
    const q = new Queries(db)
    expect(q.listSessions(['/tmp/demo'])).toHaveLength(1)
    expect(q.listSessions(['/tmp/dem'])).toHaveLength(0)
    expect(q.listSessions(['/tmp'])).toHaveLength(1)
  })

  it('builds a timeline with tool names and agent links', () => {
    indexAll()
    const t = new Queries(db).timeline('s1')
    expect(t[0]).toMatchObject({ kind: 'user', text: 'Crie um plano para o login' })
    const agentUse = t.find((i) => i.kind === 'tool_use' && i.toolName === 'Agent')!
    expect(agentUse.agentId).toBe('ag1')
    const res = t.find((i) => i.kind === 'tool_result' && i.toolUseId === 'toolu_git')!
    expect(res.toolName).toBe('Bash')
    expect(new Queries(db).timeline('s1', 'ag1').map((i) => i.kind)).toEqual(['user', 'tool_use'])
  })

  it('reprices stored usage when the table changes', () => {
    const table = { ...DEFAULT_PRICING }
    const ix = new Indexer(db, root, () => table)
    for (const f of listTranscriptFiles(root)) ix.indexFile(f)
    table['claude-haiku-5-5'] = { input: 1, output: 1, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0 }
    ix.repriceAll()
    expect(new Queries(db).subagents('s1')[0].costUsd).toBeCloseTo(0.0012, 9)
  })
})

describe('session titles', () => {
  it('ignores the opening /clear and follows the latest ai-title', () => {
    const file = path.join(root, '-tmp-demo', 'clr.jsonl')
    const line = (d: object): string => JSON.stringify({ sessionId: 'clr', cwd: '/tmp/demo', timestamp: '2026-10-22T16:00:00.000Z', ...d }) + '\n'
    const user = (content: string, extra: object = {}): string => line({ type: 'user', message: { role: 'user', content }, ...extra })
    const titleNow = (): string => {
      indexAll()
      return new Queries(db).getSession('clr')!.title
    }

    fs.writeFileSync(
      file,
      user('<local-command-caveat>Caveat</local-command-caveat>', { isMeta: true }) +
        user('<command-name>/clear</command-name>\n<command-message>clear</command-message>\n<command-args></command-args>')
    )
    expect(titleNow()).toBe('Nova conversa')

    // Indexed incrementally: the real prompt arrives in a later pass and replaces the command.
    fs.appendFileSync(file, user('Corrigir cálculo de frete'))
    expect(titleNow()).toBe('Corrigir cálculo de frete')

    fs.appendFileSync(file, line({ type: 'ai-title', aiTitle: 'Frete por zona' }) + user('agora o desconto'))
    expect(titleNow()).toBe('Frete por zona')

    fs.appendFileSync(file, line({ type: 'ai-title', aiTitle: 'Frete e desconto por zona' }))
    expect(titleNow()).toBe('Frete e desconto por zona')
  })

  it('rebuilds an index created before the current version once', () => {
    const ix = indexAll()
    expect(new Queries(db).getSession('s1')).toBeTruthy()
    expect(ix.ensureVersion()).toBe(true)
    expect(new Queries(db).getSession('s1')).toBeFalsy()
    expect(ix.ensureVersion()).toBe(false)
  })
})

describe('background sessions', () => {
  const line = (sessionId: string, d: object): string =>
    JSON.stringify({ sessionId, cwd: '/tmp/demo', timestamp: '2026-11-05T18:00:00.000Z', ...d }) + '\n'
  const user = (sessionId: string, content: string, extra: object = {}): string => line(sessionId, { type: 'user', message: { role: 'user', content }, ...extra })
  const background = (id: string): number | undefined =>
    (db.prepare('SELECT background FROM sessions WHERE id = ?').get(id) as { background: number } | undefined)?.background

  it('flags background sessions', () => {
    const bg = path.join(root, '-tmp-demo', 'bg.jsonl')
    // Header records carry no marker; the bg marker shows up on a later message line.
    fs.writeFileSync(bg, line('bg', { type: 'agent-name', agentName: 'fix-me-label' }) + user('bg', 'Objetivo: corrigir a etiqueta'))
    indexAll()
    expect(background('bg')).toBe(0)
    fs.appendFileSync(bg, user('bg', 'continua', { sessionKind: 'bg' }) + user('bg', 'mais um'))
    indexAll()
    expect(background('bg')).toBe(1)
    // A later line without the marker does not clear it.
    fs.appendFileSync(bg, user('bg', 'fim'))
    indexAll()
    expect(background('bg')).toBe(1)

    // Normal chats get an auto `agent-name` too: that alone is no background session.
    fs.writeFileSync(path.join(root, '-tmp-demo', 'named.jsonl'), line('named', { type: 'agent-name', agentName: 'env-file-editor' }) + user('named', 'editar o .env'))
    indexAll()
    expect(background('named')).toBe(0)
  })

  /** Under /tmp/sb: three normal chats (n1 oldest), a newer background session and a newer stub without any prompt. */
  function sidebarFixture(): void {
    const at = (min: number): string => `2026-11-05T18:${String(min).padStart(2, '0')}:00.000Z`
    const l = (id: string, min: number, d: object): string => JSON.stringify({ sessionId: id, cwd: '/tmp/sb', timestamp: at(min), ...d }) + '\n'
    const u = (id: string, min: number, extra: object = {}): string => l(id, min, { type: 'user', message: { role: 'user', content: `prompt ${id}` }, ...extra })
    const dir = path.join(root, '-tmp-sb')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'n1.jsonl'), u('n1', 1))
    fs.writeFileSync(path.join(dir, 'n2.jsonl'), u('n2', 2))
    fs.writeFileSync(path.join(dir, 'n3.jsonl'), u('n3', 3))
    fs.writeFileSync(path.join(dir, 'bg1.jsonl'), u('bg1', 8, { sessionKind: 'bg' }))
    fs.writeFileSync(path.join(dir, 'stub.jsonl'), l('stub', 9, { type: 'ai-title', aiTitle: 'fix-me-label' }) + l('stub', 9, { type: 'pr-link', prUrl: 'https://x/pr/1', prNumber: 1 }))
    indexAll()
  }

  it('sidebar list hides background and empty sessions', () => {
    sidebarFixture()
    const q = new Queries(db)
    expect(q.listSessions(['/tmp/sb'], 10, true, true).map((s) => s.id)).toEqual(['n3', 'n2', 'n1'])
    // The limit counts what is left after the filter: the two newest normal chats.
    expect(q.listSessions(['/tmp/sb'], 2, true, true).map((s) => s.id)).toEqual(['n3', 'n2'])
  })

  it('full list keeps background sessions flagged', () => {
    sidebarFixture()
    const all = new Queries(db).listSessions(['/tmp/sb'], 10)
    expect(all.map((s) => [s.id, s.background])).toEqual([
      ['stub', false],
      ['bg1', true],
      ['n3', false],
      ['n2', false],
      ['n1', false]
    ])
  })

  it('version bump flags old background sessions', () => {
    fs.writeFileSync(path.join(root, '-tmp-demo', 'old.jsonl'), user('old', 'tarefa em background', { sessionKind: 'bg' }))
    const ix = indexAll()
    // An index written by the previous version: no flag, older version number.
    db.prepare('UPDATE sessions SET background = 0').run()
    db.prepare(`INSERT OR REPLACE INTO kv(key, value) VALUES('indexVersion', '2')`).run()
    expect(background('old')).toBe(0)
    expect(ix.ensureVersion()).toBe(true)
    indexAll()
    expect(background('old')).toBe(1)
    expect(ix.ensureVersion()).toBe(false)
  })
})

describe('chat meta', () => {
  it('pins and renames chats, surviving an index rebuild', () => {
    const ix = indexAll()
    const q = new Queries(db)
    const b = q.listSessions(null)[0]
    q.setPinned(b.id, true)
    q.rename(b.id, '  Meu nome  ')
    const list = q.listSessions(null, 200, true)
    expect(list[0].id).toBe(b.id)
    expect(list[0].pinnedAt).not.toBeNull()
    expect(list[0].title).toBe('Meu nome')
    expect(b.pinnedAt).toBeNull()

    ix.resetAll()
    indexAll()
    expect(q.getSession(b.id)?.title).toBe('Meu nome')

    q.rename(b.id, ' ')
    q.setPinned(b.id, false)
    expect(q.getSession(b.id)?.pinnedAt).toBeNull()
    expect(q.getSession(b.id)?.title).toBe(b.title)
  })

  it('forgets every row of a deleted session', () => {
    const ix = indexAll()
    const q = new Queries(db)
    const s = q.listSessions(null)[0]
    q.setPinned(s.id, true)
    ix.forget(s.id)
    expect(q.getSession(s.id)).toBeNull()
    for (const t of ['files', 'usage', 'tool_calls', 'subagents', 'decisions', 'chat_meta']) {
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE session_id = ?`).get(s.id)).toEqual(expect.objectContaining({ n: 0 }))
    }
  })
})

describe('deleting a session', () => {
  it('forgotten session is not re-indexed when claude appends to it on exit', () => {
    const ix = indexAll()
    const q = new Queries(db)
    const f = listTranscriptFiles(root).find((x) => path.basename(x.path) === `${x.sessionId}.jsonl`)!
    ix.forget(f.sessionId)
    expect(q.getSession(f.sessionId)).toBeNull()
    const last = fs.readFileSync(f.path, 'utf8').trim().split('\n').pop()!
    fs.appendFileSync(f.path, last.replace(/"uuid":"[^"]+"/, '"uuid":"late-write"') + '\n')
    expect(ix.indexFile(f)).toBe(false)
    expect(q.getSession(f.sessionId)).toBeNull()
  })

  it('a full reindex brings forgotten sessions back', () => {
    const ix = indexAll()
    const q = new Queries(db)
    const f = listTranscriptFiles(root).find((x) => path.basename(x.path) === `${x.sessionId}.jsonl`)!
    ix.forget(f.sessionId)
    ix.resetAll()
    ix.indexFile(f)
    expect(q.getSession(f.sessionId)).not.toBeNull()
  })
})
