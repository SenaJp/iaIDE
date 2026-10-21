// Opt-in smoke test against the local ~/.claude/projects: IAIDE_REAL=1 npm test
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PRICING } from '@shared/pricing'
import { openDb } from '../src/main/db'
import { Queries } from '../src/main/services/queries'
import { Indexer, listTranscriptFiles } from '../src/main/services/transcripts/indexer'

describe.runIf(process.env.IAIDE_REAL === '1')('real transcripts', () => {
  it('indexes everything and roughly matches CLI-reported cost', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-real-'))
    const db = openDb(path.join(tmp, 'index.db'))
    const ix = new Indexer(db, path.join(os.homedir(), '.claude', 'projects'), () => DEFAULT_PRICING)
    const files = listTranscriptFiles(ix.projectsRoot)
    const t0 = performance.now()
    for (const f of files) ix.indexFile(f)
    const ms = performance.now() - t0
    const sessions = new Queries(db).listSessions(null, 100000)
    const withCli = sessions.filter((s) => s.cliCostUsd && s.cliCostUsd > 0.01)
    const ratios = withCli.map((s) => s.costUsd / s.cliCostUsd!).sort((a, b) => a - b)
    const median = ratios[Math.floor(ratios.length / 2)]
    console.log({ files: files.length, sessions: sessions.length, ms: Math.round(ms), withCli: withCli.length, median, p10: ratios[Math.floor(ratios.length * 0.1)], p90: ratios[Math.floor(ratios.length * 0.9)] })
    for (const s of withCli.slice(0, 8)) console.log(s.title.slice(0, 50), s.costUsd.toFixed(3), s.cliCostUsd!.toFixed(3), s.subagentCount)
    expect(sessions.length).toBeGreaterThan(0)
    if (ratios.length) expect(median).toBeGreaterThan(0.8)
    db.close()
  }, 300_000)
})
