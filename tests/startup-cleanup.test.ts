import { describe, expect, it } from 'vitest'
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
