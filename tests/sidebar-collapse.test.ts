import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import { sectionOpen, withSectionToggled } from '../src/shared/sidebarCollapse'
import type { Preferences } from '../src/shared/types'

const prefs = (p: Partial<Preferences> = {}): Preferences => ({ ...DEFAULT_PREFERENCES, ...p })

describe('sidebar sections', () => {
  it('collapse projects section: a click on the open title minimizes it and keeps the rest', () => {
    const before = prefs({ sidebarRunningOnly: true, projectLayout: 'list' })
    expect(sectionOpen(before, 'projects')).toBe(true)
    const after = withSectionToggled(before, 'projects')
    expect(sectionOpen(after, 'projects')).toBe(false)
    expect(after).toEqual({ ...before, collapsedSections: ['projects'] })
  })

  it('expand projects section: a click on the minimized title shows it again', () => {
    const after = withSectionToggled(prefs({ collapsedSections: ['projects'] }), 'projects')
    expect(sectionOpen(after, 'projects')).toBe(true)
    expect(after.collapsedSections).toEqual([])
  })

  it('tasks section flips without touching projects', () => {
    const closed = withSectionToggled(prefs({ collapsedSections: ['projects'] }), 'tasks')
    expect(sectionOpen(closed, 'tasks')).toBe(false)
    expect(sectionOpen(closed, 'projects')).toBe(false)
    const open = withSectionToggled(closed, 'tasks')
    expect(sectionOpen(open, 'tasks')).toBe(true)
    expect(sectionOpen(open, 'projects')).toBe(false)
    expect(sectionOpen(withSectionToggled(prefs(), 'tasks'), 'projects')).toBe(true)
  })

  it('collapsed sections preferences: kept as stored, unknown values and non-lists dropped', () => {
    expect(DEFAULT_PREFERENCES.collapsedSections).toEqual([])
    expect(withDefaults(null).collapsedSections).toEqual([])
    expect(withDefaults({ collapsedSections: ['tasks', 'projects'] }).collapsedSections).toEqual(['tasks', 'projects'])
    expect(withDefaults({ collapsedSections: ['tasks', 'chats'] } as unknown as Partial<Preferences>).collapsedSections).toEqual(['tasks'])
    for (const bad of ['tasks', 3, null, { tasks: true }, ['tasks', 1]]) {
      expect(withDefaults({ collapsedSections: bad } as unknown as Partial<Preferences>).collapsedSections).toEqual([])
    }
  })
})

describe('older collapse preferences', () => {
  it('project and chat collapse lists from older profiles are dropped', () => {
    const old = { ...DEFAULT_PREFERENCES, collapsedProjects: ['p1'], collapsedChats: ['/r'] } as unknown as Partial<Preferences>
    const p = withDefaults(old)
    expect('collapsedProjects' in p).toBe(false)
    expect('collapsedChats' in p).toBe(false)
    expect(p).toEqual(DEFAULT_PREFERENCES)
  })
})
