import { describe, expect, it } from 'vitest'
import { StartupCleanup, type StartupCleanupDeps, startThenClean } from '../src/main/services/startupCleanup'
import type { AttentionItem } from '../src/shared/attention'
import { type CleanupResult, type CleanupSkip, autoCleanupSummary } from '../src/shared/cleanup'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import type { Preferences } from '../src/shared/types'

const wt = { projectId: 'p', projectName: 'App', path: '/r/app/wt', title: 'wt', branch: 'feat' }
const kept = (reason: CleanupSkip['reason']): CleanupSkip => ({ ...wt, reason, latestChat: null })
const result = (chats: number, removed: number, skipped: CleanupSkip[] = []): CleanupResult => ({
  trashedChats: chats,
  removed: Array.from({ length: removed }, (_, i) => ({ ...wt, path: `/r/app/wt${i}`, branchDeleted: true })),
  skipped
})

describe('auto cleanup preference', () => {
  it('defaults on; a non-boolean stored value reads as on', () => {
    expect(DEFAULT_PREFERENCES.autoCleanup).toBe(true)
    expect(withDefaults({}).autoCleanup).toBe(true)
    expect(withDefaults({ autoCleanup: 'no' } as unknown as Partial<Preferences>).autoCleanup).toBe(true)
    expect(withDefaults({ autoCleanup: false }).autoCleanup).toBe(false)
  })
})

describe('auto cleanup summary', () => {
  it('summary counts chats, worktrees and the day limit', () => {
    const item = autoCleanupSummary(result(3, 1), 7, 1000)!
    expect(item).toEqual({
      id: 'cleanup-auto-1000',
      sessionId: '',
      cwd: '',
      kind: 'cleanup',
      title: 'Limpeza automática',
      body: '3 conversas para a Lixeira e 1 worktree removida (paradas há mais de 7 dias).',
      at: 1000,
      read: false
    })
    expect(autoCleanupSummary(result(1, 0), 1, 5)!.body).toBe('1 conversa para a Lixeira (paradas há mais de 1 dia).')
    expect(autoCleanupSummary(result(0, 2), 30, 5)!.body).toBe('2 worktrees removidas (paradas há mais de 30 dias).')
  })

  it('summary counts kept work only for unsaved work', () => {
    const body = autoCleanupSummary(result(2, 0, [kept('Alterações sem commit'), kept('Commits fora da main'), kept('Terminal aberto')]), 7, 5)!.body
    expect(body).toBe('2 conversas para a Lixeira (paradas há mais de 7 dias). 2 worktrees com trabalho não salvo ficaram.')
    expect(autoCleanupSummary(result(0, 1, [kept('Alterações sem commit')]), 7, 5)!.body).toBe(
      '1 worktree removida (paradas há mais de 7 dias). 1 worktree com trabalho não salvo ficou.'
    )
  })

  it('nothing removed gives no center item', () => {
    expect(autoCleanupSummary(result(0, 0), 7, 5)).toBeNull()
    expect(autoCleanupSummary(result(0, 0, [kept('Alterações sem commit')]), 7, 5)).toBeNull()
  })
})

function setup(over: Partial<StartupCleanupDeps> & { outcome?: CleanupResult | Error } = {}) {
  const runs: { days: number; pending: Record<string, unknown>; tabs: string[] }[] = []
  const notes: AttentionItem[] = []
  const errors: string[] = []
  const svc = new StartupCleanup({
    enabled: () => true,
    days: () => 14,
    pending: () => ({ s1: 'waiting', s2: 'unread' }),
    run: async (days, pending, tabs) => {
      runs.push({ days, pending, tabs })
      if (over.outcome instanceof Error) throw over.outcome
      return over.outcome ?? result(2, 1)
    },
    notify: (item) => notes.push(item),
    now: () => 42,
    logError: (m) => errors.push(m),
    ...over
  })
  return { svc, runs, notes, errors }
}

describe('startup cleanup', () => {
  it('runs once with the configured days, no tabs and the known pending chats', async () => {
    const t = setup()
    const r = await t.svc.runOnce()
    expect(t.runs).toEqual([{ days: 14, pending: { s1: 'waiting', s2: 'unread' }, tabs: [] }])
    expect(r).toEqual(result(2, 1))
    expect(t.notes).toEqual([autoCleanupSummary(result(2, 1), 14, 42)])
  })

  it('runs once with the configured days only after the first backfill', async () => {
    const t = setup()
    let finishBackfill = (): void => {}
    const started = startThenClean(() => new Promise<void>((r) => (finishBackfill = r)), t.svc)
    await new Promise((r) => setTimeout(r, 0))
    expect(t.runs).toEqual([])
    finishBackfill()
    await started
    expect(t.runs).toHaveLength(1)
  })

  it('only once per launch', async () => {
    const t = setup()
    await t.svc.runOnce()
    expect(await t.svc.runOnce()).toBeNull()
    expect(t.runs).toHaveLength(1)
    expect(t.notes).toHaveLength(1)
  })

  it('off does nothing', async () => {
    const t = setup({ enabled: () => false })
    expect(await t.svc.runOnce()).toBeNull()
    expect(t.runs).toEqual([])
    expect(t.notes).toEqual([])
  })

  it('nothing removed makes no center item', async () => {
    const t = setup({ outcome: result(0, 0, [kept('Alterações sem commit')]) })
    await t.svc.runOnce()
    expect(t.runs).toHaveLength(1)
    expect(t.notes).toEqual([])
  })

  it('failure is logged and makes no item', async () => {
    const t = setup({ outcome: new Error('git broke') })
    expect(await t.svc.runOnce()).toBeNull()
    expect(t.errors).toEqual(['[cleanup] automatic cleanup failed'])
    expect(t.notes).toEqual([])
  })
})
