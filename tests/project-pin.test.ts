import { describe, expect, it } from 'vitest'
import { sortProjects } from '../src/shared/projects'
import type { Project } from '../src/shared/types'

const proj = (name: string, pinnedAt: number | null = null): Project => ({ id: name, name, repoPath: `/r/${name}`, createdAt: 0, color: null, pinnedAt })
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

  it('leaves the input list untouched', () => {
    const list = [proj('b'), proj('a', 1)]
    sortProjects(list)
    expect(names(list)).toEqual(['b', 'a'])
  })
})
