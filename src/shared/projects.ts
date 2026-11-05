// Sidebar order of projects, kept pure so the rule is unit-tested.
import type { Project } from './types'

/** Pinned projects first, last pinned on top; then the rest by name, ignoring case. */
export function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    if (a.pinnedAt !== null && b.pinnedAt !== null) return b.pinnedAt - a.pinnedAt
    if (a.pinnedAt !== null) return -1
    if (b.pinnedAt !== null) return 1
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })
}
