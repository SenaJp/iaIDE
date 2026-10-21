import fs from 'node:fs'
import path from 'node:path'
import type { IndexStatus } from '@shared/types'
import { type Indexer, classifyFile, listTranscriptFiles } from './indexer'

const DEBOUNCE_MS = 250

/** Backfills the whole projects dir, then follows changes via a recursive fs.watch. */
export class TranscriptWatcher {
  private pending = new Set<string>()
  private timer: NodeJS.Timeout | null = null
  private watcher: fs.FSWatcher | null = null
  status: IndexStatus = { indexing: false, filesIndexed: 0, filesTotal: 0, lastRunAt: null }

  constructor(
    private indexer: Indexer,
    private onChanged: (sessionIds: string[]) => void,
    private onStatus: (s: IndexStatus) => void
  ) {}

  async start(): Promise<void> {
    this.watch()
    await this.backfill()
  }

  async backfill(): Promise<void> {
    const files = listTranscriptFiles(this.indexer.projectsRoot)
    // Newest first so the UI fills in with relevant sessions quickly.
    files.sort((a, b) => mtime(b.path) - mtime(a.path))
    this.status = { indexing: true, filesIndexed: 0, filesTotal: files.length, lastRunAt: this.status.lastRunAt }
    this.onStatus(this.status)
    let changed = new Set<string>()
    for (let i = 0; i < files.length; i++) {
      try {
        if (this.indexer.indexFile(files[i])) changed.add(files[i].sessionId)
      } catch (e) {
        console.error('[indexer]', files[i].path, e)
      }
      this.status.filesIndexed = i + 1
      if (i % 20 === 19) {
        this.onStatus({ ...this.status })
        if (changed.size) this.onChanged([...changed])
        changed = new Set()
        await new Promise((r) => setImmediate(r)) // keep the main process responsive
      }
    }
    this.status = { indexing: false, filesIndexed: files.length, filesTotal: files.length, lastRunAt: Date.now() }
    this.onStatus(this.status)
    if (changed.size) this.onChanged([...changed])
  }

  private watch(): void {
    const root = this.indexer.projectsRoot
    try {
      fs.mkdirSync(root, { recursive: true })
      this.watcher = fs.watch(root, { recursive: true }, (_evt, name) => {
        if (!name) return
        const full = path.join(root, name.toString())
        if (full.endsWith('.jsonl')) this.enqueue(full)
        else if (full.endsWith('.meta.json')) this.enqueue(full.replace(/\.meta\.json$/, '.jsonl'))
      })
    } catch (e) {
      console.error('[watcher] fs.watch failed', e)
    }
  }

  private enqueue(file: string): void {
    this.pending.add(file)
    if (this.timer) return
    this.timer = setTimeout(() => this.drain(), DEBOUNCE_MS)
  }

  private drain(): void {
    this.timer = null
    const files = [...this.pending]
    this.pending.clear()
    const changed = new Set<string>()
    for (const p of files) {
      const f = classifyFile(this.indexer.projectsRoot, p)
      if (!f) continue
      try {
        if (this.indexer.indexFile(f)) changed.add(f.sessionId)
      } catch (e) {
        console.error('[indexer]', p, e)
      }
    }
    if (changed.size) this.onChanged([...changed])
  }

  stop(): void {
    this.watcher?.close()
    if (this.timer) clearTimeout(this.timer)
  }
}

function mtime(p: string): number {
  try {
    return fs.statSync(p).mtimeMs
  } catch {
    return 0
  }
}
