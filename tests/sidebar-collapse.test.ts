import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, withDefaults } from '../src/shared/preferences'
import { type KeyLike, collapseAllShortcut, isCollapseAllKey } from '../src/shared/shortcuts'
import {
  afterWorktreeClick,
  allToggled,
  chatsOpen,
  collapseAllLabel,
  projectOpen,
  sectionOpen,
  withAllToggled,
  withProjectOpen,
  withSectionToggled,
  worktreeClick,
  worktreeHint
} from '../src/shared/sidebarCollapse'
import type { Preferences } from '../src/shared/types'

const prefs = (p: Partial<Preferences> = {}): Preferences => ({ ...DEFAULT_PREFERENCES, ...p })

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

  it('a stored list of strings is kept', () => {
    const p = withDefaults({ collapsedProjects: ['p1', 'p2'], collapsedChats: ['/repo/wt'] })
    expect(p.collapsedProjects).toEqual(['p1', 'p2'])
    expect(p.collapsedChats).toEqual(['/repo/wt'])
  })

  it('a stored list with anything but strings collapses nothing', () => {
    const p = withDefaults({ collapsedProjects: ['p1', 3, 'p2'], collapsedChats: [null, '/repo/wt'] } as unknown as Partial<Preferences>)
    expect(p.collapsedProjects).toEqual([])
    expect(p.collapsedChats).toEqual([])
    expect(projectOpen(p, 'p1')).toBe(true)
    expect(chatsOpen(p, '/repo/wt')).toBe(true)
  })
})

describe('worktree click', () => {
  it('clicking the open worktree hides its chats, clicking again shows them', () => {
    const hidden = afterWorktreeClick(prefs(), '/a', '/a')
    expect(chatsOpen(hidden, '/a')).toBe(false)
    const shown = afterWorktreeClick(hidden, '/a', '/a')
    expect(chatsOpen(shown, '/a')).toBe(true)
  })

  it('clicking another worktree shows its chats and leaves the open one as it was', () => {
    const p = afterWorktreeClick(prefs({ collapsedChats: ['/a', '/b'] }), '/b', '/a')
    expect(chatsOpen(p, '/b')).toBe(true)
    expect(chatsOpen(p, '/a')).toBe(false)
    const q = afterWorktreeClick(prefs(), '/b', '/a')
    expect(chatsOpen(q, '/b')).toBe(true)
    expect(chatsOpen(q, '/a')).toBe(true)
    // Nothing open yet (overview on screen): the click opens the worktree with its chats.
    expect(chatsOpen(afterWorktreeClick(prefs({ collapsedChats: ['/b'] }), '/b', null), '/b')).toBe(true)
  })

  it('keeps the other preferences', () => {
    const p = afterWorktreeClick(prefs({ sidebarRunningOnly: true, collapsedProjects: ['p1'] }), '/a', '/a')
    expect(p.sidebarRunningOnly).toBe(true)
    expect(p.collapsedProjects).toEqual(['p1'])
  })
})

describe('worktree click on what is on screen', () => {
  it('the worktree on screen flips its chats', () => {
    const hidden = worktreeClick({ prefs: prefs(), view: { kind: 'worktree', path: '/a' } }, '/a')
    expect(hidden && chatsOpen(hidden, '/a')).toBe(false)
    const shown = worktreeClick({ prefs: prefs({ collapsedChats: ['/a'] }), view: { kind: 'worktree', path: '/a' } }, '/a')
    expect(shown && chatsOpen(shown, '/a')).toBe(true)
  })

  it('another worktree on screen: the clicked one shows its chats, the one on screen keeps them hidden', () => {
    const p = worktreeClick({ prefs: prefs({ collapsedChats: ['/a', '/b'] }), view: { kind: 'worktree', path: '/a' } }, '/b')
    expect(p && chatsOpen(p, '/b')).toBe(true)
    expect(p && chatsOpen(p, '/a')).toBe(false)
    // Chats already shown: nothing to save, the click only opens the worktree.
    expect(worktreeClick({ prefs: prefs(), view: { kind: 'worktree', path: '/a' } }, '/b')).toBeNull()
  })

  it('no worktree on screen: the clicked one shows its chats', () => {
    const p = worktreeClick({ prefs: prefs({ collapsedChats: ['/b'] }), view: { kind: 'overview' } }, '/b')
    expect(p && chatsOpen(p, '/b')).toBe(true)
    expect(worktreeClick({ prefs: prefs(), view: { kind: 'overview' } }, '/b')).toBeNull()
  })
})

describe('chats open by default', () => {
  it('a worktree nobody collapsed shows its chats', () => {
    expect(chatsOpen(prefs(), '/a')).toBe(true)
    expect(chatsOpen(prefs({ collapsedChats: ['/b'] }), '/a')).toBe(true)
  })

  it('a worktree that appears after collapse-all shows its chats', () => {
    const p = withAllToggled(prefs(), ['p1'], ['/a'])
    expect(chatsOpen(p, '/a')).toBe(false)
    expect(chatsOpen(p, '/new')).toBe(true)
  })
})

describe('worktree hint', () => {
  it('the open worktree tells what a click does', () => {
    expect(worktreeHint(prefs(), '/a', true)).toBe('Clique de novo para recolher as conversas')
    expect(worktreeHint(prefs({ collapsedChats: ['/a'] }), '/a', true)).toBe('Clique de novo para mostrar as conversas')
  })

  it('a worktree that is not open has no hint', () => {
    expect(worktreeHint(prefs(), '/a', false)).toBeUndefined()
    expect(worktreeHint(prefs({ collapsedChats: ['/a'] }), '/a', false)).toBeUndefined()
  })
})

describe('collapse all label', () => {
  it('reads "Recolher tudo" while any project is open', () => {
    expect(collapseAllLabel(prefs(), ['p1', 'p2'])).toBe('Recolher tudo')
    expect(collapseAllLabel(prefs({ collapsedProjects: ['p1'] }), ['p1', 'p2'])).toBe('Recolher tudo')
  })

  it('reads "Expandir tudo" when every project is collapsed', () => {
    expect(collapseAllLabel(prefs({ collapsedProjects: ['p1', 'p2'] }), ['p1', 'p2'])).toBe('Expandir tudo')
  })

  it('has no button without projects', () => {
    expect(collapseAllLabel(prefs(), [])).toBeNull()
    expect(collapseAllLabel(prefs({ collapsedProjects: ['gone'] }), [])).toBeNull()
  })

  it('ids not in the list do not change the label', () => {
    expect(collapseAllLabel(prefs({ collapsedProjects: ['gone'] }), ['p1'])).toBe('Recolher tudo')
    expect(collapseAllLabel(prefs({ collapsedProjects: ['gone', 'p1'] }), ['p1'])).toBe('Expandir tudo')
  })
})

describe('toggle all projects', () => {
  it('collapse-all collapses every project, also one opened by hand', () => {
    const p = withAllToggled(prefs({ collapsedProjects: ['p2'] }), ['p1', 'p2', 'p3'], [])
    for (const id of ['p1', 'p2', 'p3']) expect(projectOpen(p, id)).toBe(false)
    expect(collapseAllLabel(p, ['p1', 'p2', 'p3'])).toBe('Expandir tudo')
  })

  it('expand-all opens every project', () => {
    const p = withAllToggled(prefs({ collapsedProjects: ['p1', 'p2'] }), ['p1', 'p2'], [])
    expect(projectOpen(p, 'p1')).toBe(true)
    expect(projectOpen(p, 'p2')).toBe(true)
    expect(collapseAllLabel(p, ['p1', 'p2'])).toBe('Recolher tudo')
  })

  it('applies to every registered project, hidden by the eye filter or not, and keeps other preferences', () => {
    const p = withAllToggled(prefs({ sidebarRunningOnly: true, theme: 'x' }), ['shown', 'hidden'], [])
    expect(projectOpen(p, 'shown')).toBe(false)
    expect(projectOpen(p, 'hidden')).toBe(false)
    expect(p.sidebarRunningOnly).toBe(true)
    expect(p.theme).toBe('x')
  })

  it('opening or collapsing one project by hand touches only it', () => {
    const closed = withProjectOpen(prefs(), 'p1', false)
    expect(projectOpen(closed, 'p1')).toBe(false)
    expect(projectOpen(closed, 'p2')).toBe(true)
    const open = withProjectOpen(prefs({ collapsedProjects: ['p1', 'p2'] }), 'p1', true)
    expect(projectOpen(open, 'p1')).toBe(true)
    expect(projectOpen(open, 'p2')).toBe(false)
    expect(projectOpen(prefs(), 'p1')).toBe(true)
  })
})

describe('toggle all on the sidebar state', () => {
  // Eye filter on and nothing in flight: the filter hides every group, collapse-all still reaches all of them.
  const state = (p: Partial<Preferences> = {}) => ({
    prefs: prefs({ sidebarRunningOnly: true, ...p }),
    projects: [{ id: 'p1' }, { id: 'p2' }],
    worktrees: { p1: [{ path: '/p1' }, { path: '/p1/wt' }], p2: [{ path: '/p2' }] }
  })

  it('collapses every registered project and every listed worktree, hidden by the eye filter or not', () => {
    const p = allToggled(state())
    expect([...p.collapsedProjects].sort()).toEqual(['p1', 'p2'])
    expect([...p.collapsedChats].sort()).toEqual(['/p1', '/p1/wt', '/p2'])
    expect(p.sidebarRunningOnly).toBe(true)
  })

  it('expands every project and worktree when all projects are collapsed', () => {
    const p = allToggled(state({ collapsedProjects: ['p1', 'p2'], collapsedChats: ['/p1', '/p1/wt', '/p2'] }))
    expect(p.collapsedProjects).toEqual([])
    expect(p.collapsedChats).toEqual([])
  })
})

describe('toggle all chats', () => {
  it('collapse-all hides the chats of every worktree, so a project opened by hand shows worktrees without cards', () => {
    const p = withAllToggled(prefs(), ['p1'], ['/a', '/b'])
    const reopened = withProjectOpen(p, 'p1', true)
    expect(projectOpen(reopened, 'p1')).toBe(true)
    expect(chatsOpen(reopened, '/a')).toBe(false)
    expect(chatsOpen(reopened, '/b')).toBe(false)
  })

  it('expand-all shows the chats of every worktree', () => {
    const p = withAllToggled(prefs({ collapsedProjects: ['p1'], collapsedChats: ['/a', '/b'] }), ['p1'], ['/a', '/b'])
    expect(chatsOpen(p, '/a')).toBe(true)
    expect(chatsOpen(p, '/b')).toBe(true)
  })
})

describe('collapse all key', () => {
  const key = (k: Partial<KeyLike> = {}): KeyLike => ({ key: 'e', metaKey: false, ctrlKey: false, shiftKey: true, altKey: false, ...k })

  it('cmd shift e on macOS and ctrl shift e elsewhere match', () => {
    expect(isCollapseAllKey(key({ metaKey: true }), 'darwin')).toBe(true)
    // Shift held makes the browser report the key as "E".
    expect(isCollapseAllKey(key({ metaKey: true, key: 'E' }), 'darwin')).toBe(true)
    expect(isCollapseAllKey(key({ ctrlKey: true, key: 'E' }), 'linux')).toBe(true)
    expect(isCollapseAllKey(key({ ctrlKey: true }), 'win32')).toBe(true)
  })

  it('other combinations do not match', () => {
    expect(isCollapseAllKey(key({ metaKey: true, shiftKey: false }), 'darwin')).toBe(false)
    expect(isCollapseAllKey(key({ metaKey: true, altKey: true }), 'darwin')).toBe(false)
    expect(isCollapseAllKey(key({ metaKey: true, key: 'b' }), 'darwin')).toBe(false)
    expect(isCollapseAllKey(key(), 'darwin')).toBe(false)
    expect(isCollapseAllKey(key({ ctrlKey: true }), 'darwin')).toBe(false)
    expect(isCollapseAllKey(key({ metaKey: true }), 'linux')).toBe(false)
    expect(isCollapseAllKey(key({ metaKey: true, ctrlKey: true }), 'darwin')).toBe(false)
    expect(isCollapseAllKey(key({ ctrlKey: true, altKey: true }), 'linux')).toBe(false)
    // Ctrl+E is the terminal's "end of line" off macOS: without Shift it stays with the terminal.
    expect(isCollapseAllKey(key({ ctrlKey: true, shiftKey: false }), 'linux')).toBe(false)
    expect(isCollapseAllKey(key({ ctrlKey: true, shiftKey: false }), 'win32')).toBe(false)
    expect(isCollapseAllKey(key({ ctrlKey: true, metaKey: true }), 'linux')).toBe(false)
  })

  it('a held key toggles once', () => {
    expect(isCollapseAllKey(key({ metaKey: true, repeat: true }), 'darwin')).toBe(false)
    expect(isCollapseAllKey(key({ ctrlKey: true, repeat: true }), 'linux')).toBe(false)
  })

  it('the button label shows the shortcut of the platform', () => {
    expect(collapseAllShortcut('darwin')).toBe('⌘⇧E')
    expect(collapseAllShortcut('linux')).toBe('Ctrl+Shift+E')
    expect(collapseAllShortcut('win32')).toBe('Ctrl+Shift+E')
  })
})

describe('sidebar sections', () => {
  it('collapse projects section: a click on the open title minimizes it and keeps the rest', () => {
    const before = prefs({ collapsedProjects: ['p1'], collapsedChats: ['/repo/wt'], sidebarRunningOnly: true })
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
