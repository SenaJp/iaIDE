import { describe, expect, it } from 'vitest'
import { quickChatPath, sortProjects } from '../src/shared/projects'
import { pinProject, pinTarget, type PinDeps } from '../src/renderer/src/features/sidebar/projectPin'
import type { Project, Worktree } from '../src/shared/types'

const proj = (name: string, pinnedAt: number | null = null): Project => ({ id: name, name, repoPath: `/r/${name}`, createdAt: 0, color: null, pinnedAt, emoji: null, principalBranch: null })
const names = (l: Project[]): string[] => l.map((p) => p.name)

describe('sidebar project order', () => {
  it('pinned first newest pin first then by name', () => {
    const list = [proj('delta'), proj('alpha', 100), proj('charlie'), proj('bravo', 300), proj('echo', 200)]
    expect(names(sortProjects(list))).toEqual(['bravo', 'echo', 'alpha', 'charlie', 'delta'])
  })

  it('order edge cases', () => {
    // Names that differ only by case sort ignoring it.
    expect(names(sortProjects([proj('Billing'), proj('api'), proj('Zeta'), proj('beta')]))).toEqual(['api', 'beta', 'Billing', 'Zeta'])
    // All pinned: pin time only, even against name order.
    expect(names(sortProjects([proj('a', 1), proj('c', 3), proj('b', 2)]))).toEqual(['c', 'b', 'a'])
    // None pinned: name order.
    expect(names(sortProjects([proj('c'), proj('a'), proj('b')]))).toEqual(['a', 'b', 'c'])
    // A pin at epoch 0 is still a pin.
    expect(names(sortProjects([proj('a'), proj('z', 0)]))).toEqual(['z', 'a'])
  })

  it('accented names sort next to their letter', () => {
    expect(names(sortProjects([proj('zeta'), proj('Ábaco'), proj('beta'), proj('Écho'), proj('delta'), proj('abc')]))).toEqual(['Ábaco', 'abc', 'beta', 'delta', 'Écho', 'zeta'])
    // Names equal but for accent or case keep one fixed order, whatever the input order.
    expect(names(sortProjects([proj('Eco'), proj('éco'), proj('eco')]))).toEqual(names(sortProjects([proj('eco'), proj('Eco'), proj('éco')])))
  })

  it('leaves the input list untouched', () => {
    const list = [proj('b'), proj('a', 1)]
    sortProjects(list)
    expect(names(list)).toEqual(['b', 'a'])
  })
})

/** A store and a disk: `save` writes the disk (or fails), `reload` copies the disk into the store. */
function harness(initial: Project[], opts: { fail?: boolean } = {}): { deps: PinDeps; store: () => Project[]; disk: () => Project[] } {
  let store = initial
  let disk = initial
  let t = 1000
  const deps: PinDeps = {
    getProjects: () => store,
    setProjects: (l) => {
      store = l
    },
    save: async (id, pinned) => {
      if (opts.fail) throw new Error('no handler')
      disk = disk.map((p) => (p.id === id ? { ...p, pinnedAt: pinned ? t : null } : p))
    },
    reload: async () => {
      store = disk
    },
    now: () => ++t
  }
  return { deps, store: () => store, disk: () => disk }
}

describe('sidebar pin action', () => {
  it('pinning moves the project above unpinned ones', async () => {
    const h = harness([proj('a'), proj('b'), proj('c')])
    const done = pinProject('c', true, h.deps)
    // Optimistic: the store moves before the save resolves, stamped with now().
    expect(names(sortProjects(h.store()))).toEqual(['c', 'a', 'b'])
    expect(h.store().find((p) => p.id === 'c')?.pinnedAt).toBe(1001)
    await done
    // Pinned in name order, so only the pin time can put the last pinned first.
    await pinProject('a', true, h.deps)
    expect(h.store().find((p) => p.id === 'a')?.pinnedAt).toBe(1002)
    expect(names(sortProjects(h.store()))).toEqual(['a', 'c', 'b'])
    await pinProject('b', true, h.deps)
    expect(names(sortProjects(h.store()))).toEqual(['b', 'a', 'c'])
    expect(h.disk().map((p) => p.pinnedAt !== null)).toEqual([true, true, true])
  })

  it('the pin control asks for the opposite state', () => {
    expect(pinTarget(proj('a'))).toBe(true)
    expect(pinTarget(proj('a', 5))).toBe(false)
    expect(pinTarget(proj('a', 0))).toBe(false)
  })

  it('unpinning returns the project to name order', async () => {
    const h = harness([proj('a'), proj('b', 5), proj('c', 3)])
    await pinProject('b', false, h.deps)
    expect(names(sortProjects(h.store()))).toEqual(['c', 'a', 'b'])
    expect(h.store().find((p) => p.id === 'b')?.pinnedAt).toBeNull()
    expect(h.disk().find((p) => p.id === 'b')?.pinnedAt).toBeNull()
  })

  it('reloads when saving fails', async () => {
    const h = harness([proj('a'), proj('b')], { fail: true })
    await pinProject('b', true, h.deps)
    // The store shows what disk has: b is not pinned.
    expect(h.store().map((p) => [p.name, p.pinnedAt])).toEqual([
      ['a', null],
      ['b', null]
    ])
    expect(names(sortProjects(h.store()))).toEqual(['a', 'b'])
  })
})

const wt = (p: string, isMain: boolean): Worktree => ({ path: p, projectId: 'a', branch: 'main', head: '0', title: p, isMain, locked: false, createdAt: null, ephemeral: false })

describe('quick chat', () => {
  it('quick chat opens in the main worktree', () => {
    // git reports the main checkout under its real path, which can differ from the stored repo path.
    expect(quickChatPath(proj('a'), [wt('/w/feature', false), wt('/real/a', true)])).toBe('/real/a')
    expect(quickChatPath(proj('a'), [wt('/r/a', true), wt('/w/x', false)])).toBe('/r/a')
  })

  it('quick chat falls back to the repo path', () => {
    expect(quickChatPath(proj('a'), [])).toBe('/r/a')
    expect(quickChatPath(proj('a'), undefined)).toBe('/r/a')
    // A list without the main checkout (not loaded yet) never picks a demand worktree.
    expect(quickChatPath(proj('a'), [wt('/w/feature', false)])).toBe('/r/a')
  })
})
