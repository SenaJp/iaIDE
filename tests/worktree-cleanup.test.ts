import { describe, expect, it } from 'vitest'
import { IDLE_MS, SWEEP_EVERY_MS, cleanupMessage, cleanupVerdict, defaultBranchFrom, sweepEveryMs, type CleanupFacts } from '../src/shared/worktreeCleanup'

const NOW = 10 * IDLE_MS
const facts = (over: Partial<CleanupFacts> = {}): CleanupFacts => ({
  isMain: false,
  locked: false,
  branch: 'feat/x',
  principal: 'main',
  ownCommits: true,
  merged: true,
  discarded: false,
  dirty: false,
  busy: false,
  lastActivityMs: NOW - 2 * IDLE_MS,
  ...over
})

describe('cleanupVerdict', () => {
  it('removes a merged idle clean worktree', () => {
    expect(cleanupVerdict(facts(), NOW)).toBe('remove')
  })

  it('keeps a dirty worktree', () => {
    expect(cleanupVerdict(facts({ dirty: true }), NOW)).toBe('dirty')
  })

  it('keeps an unmerged or commitless branch', () => {
    expect(cleanupVerdict(facts({ merged: false }), NOW)).toBe('unmerged')
    expect(cleanupVerdict(facts({ ownCommits: false }), NOW)).toBe('no-own-commit')
  })

  it('keeps a branch whose logged commits left the principal branch', () => {
    expect(cleanupVerdict(facts({ discarded: true }), NOW)).toBe('discarded')
  })

  it('one hour boundary', () => {
    expect(IDLE_MS).toBe(60 * 60 * 1000)
    expect(cleanupVerdict(facts({ lastActivityMs: NOW - IDLE_MS + 1 }), NOW)).toBe('recent')
    expect(cleanupVerdict(facts({ lastActivityMs: NOW - IDLE_MS }), NOW)).toBe('remove')
  })

  it('keeps a busy worktree', () => {
    expect(cleanupVerdict(facts({ busy: true }), NOW)).toBe('busy')
  })

  it('keeps main locked and detached', () => {
    expect(cleanupVerdict(facts({ isMain: true }), NOW)).toBe('main')
    expect(cleanupVerdict(facts({ locked: true }), NOW)).toBe('locked')
    expect(cleanupVerdict(facts({ branch: null }), NOW)).toBe('detached')
    // A linked worktree that has the principal branch itself checked out.
    expect(cleanupVerdict(facts({ branch: 'main' }), NOW)).toBe('principal')
  })

  it('no principal branch removes nothing', () => {
    expect(cleanupVerdict(facts({ principal: null }), NOW)).toBe('no-principal')
  })
})

describe('defaultBranchFrom', () => {
  it('default branch order', () => {
    expect(defaultBranchFrom('refs/remotes/origin/trunk', true, true)).toBe('trunk')
    expect(defaultBranchFrom(null, true, true)).toBe('main')
    expect(defaultBranchFrom(null, false, true)).toBe('master')
    expect(defaultBranchFrom(null, false, false)).toBeNull()
  })
})

describe('cleanup text and cadence', () => {
  it('cleanup message', () => {
    expect(cleanupMessage('feat/x', 'main')).toBe('Worktree feat/x removida (já estava na main)')
  })

  it('sweeps every 15 minutes', () => {
    expect(SWEEP_EVERY_MS).toBe(15 * 60 * 1000)
  })

  it('IAIDE_SWEEP_MS parsing', () => {
    // Missing or invalid: the 15 min default.
    for (const raw of [undefined, '', '  ', 'abc', '0', '-5', '-6000', 'Infinity', 'NaN']) expect(sweepEveryMs(raw)).toBe(15 * 60 * 1000)
    // Positive but below the floor: 1000 ms, never a 1 ms timer.
    expect(sweepEveryMs('1')).toBe(1000)
    expect(sweepEveryMs('999')).toBe(1000)
    expect(sweepEveryMs('1000')).toBe(1000)
    expect(sweepEveryMs('6000')).toBe(6000)
  })
})
