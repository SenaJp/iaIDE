import type { AttentionItem, Pending } from '@shared/attention'
import { type CleanupResult, autoCleanupSummary } from '@shared/cleanup'

export interface StartupCleanupDeps {
  /** `autoCleanup` preference. */
  enabled: () => boolean
  /** `cleanupDays` preference. */
  days: () => number
  /** Waiting and unread chats main knows of from the live hook state. */
  pending: () => Record<string, Pending>
  run: (days: number, pending: Record<string, Pending>, tabs: string[]) => Promise<CleanupResult>
  /** Hand the summary to the window (held until it listens). */
  notify: (item: AttentionItem) => void
  now: () => number
  logError: (message: string, error: unknown) => void
}

/** "Limpar conversas e worktrees antigas", run by itself the first time it is asked in this launch of the app. */
export class StartupCleanup {
  private ran = false

  constructor(private d: StartupCleanupDeps) {}

  async runOnce(): Promise<CleanupResult | null> {
    if (this.ran) return null
    this.ran = true
    if (!this.d.enabled()) return null
    const days = this.d.days()
    try {
      // At start no chat tab is open yet.
      const result = await this.d.run(days, this.d.pending(), [])
      const item = autoCleanupSummary(result, days, this.d.now())
      if (item) this.d.notify(item)
      return result
    } catch (e) {
      this.d.logError('[cleanup] automatic cleanup failed', e)
      return null
    }
  }
}

/** Start the transcript watcher, then clean: its first backfill dates chats used while the app was closed. */
export async function startThenClean(startWatcher: () => Promise<void>, cleanup: Pick<StartupCleanup, 'runOnce'>): Promise<void> {
  await startWatcher()
  await cleanup.runOnce()
}
