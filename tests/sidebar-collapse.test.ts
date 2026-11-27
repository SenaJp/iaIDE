import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import type { Preferences } from '../src/shared/types'

describe('collapsed preferences', () => {
  it('default and old stored preferences collapse nothing', () => {
    expect(DEFAULT_PREFERENCES.collapsedProjects).toEqual([])
    expect(DEFAULT_PREFERENCES.collapsedChats).toEqual([])
    const { collapsedProjects: _p, collapsedChats: _c, ...old } = DEFAULT_PREFERENCES
    expect(withDefaults(old).collapsedProjects).toEqual([])
    expect(withDefaults(old).collapsedChats).toEqual([])
    expect(withDefaults(null).collapsedProjects).toEqual([])
    expect(withDefaults(null).collapsedChats).toEqual([])
  })

  it('a stored value that is not a list collapses nothing', () => {
    for (const bad of ['p1', 7, null, { p1: true }]) {
      const p = withDefaults({ collapsedProjects: bad, collapsedChats: bad } as unknown as Partial<Preferences>)
      expect(p.collapsedProjects).toEqual([])
      expect(p.collapsedChats).toEqual([])
    }
  })

  it('stored strings are kept and other entries dropped', () => {
    const p = withDefaults({ collapsedProjects: ['p1', 3, 'p2'], collapsedChats: [null, '/repo/wt'] } as unknown as Partial<Preferences>)
    expect(p.collapsedProjects).toEqual(['p1', 'p2'])
    expect(p.collapsedChats).toEqual(['/repo/wt'])
  })
})
