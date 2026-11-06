// Sidebar order of projects and quick chat folder, kept pure so the rules are unit-tested.
import type { Project, Worktree } from './types'

/** Pinned projects first, last pinned on top; then the rest by name, ignoring case and accents (Á next to A). */
export function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    if (a.pinnedAt !== null && b.pinnedAt !== null) return b.pinnedAt - a.pinnedAt
    if (a.pinnedAt !== null) return -1
    if (b.pinnedAt !== null) return 1
    // Fixed locale so the order does not follow the machine's; names equal but for case/accent still get one order.
    return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }) || a.name.localeCompare(b.name, 'pt-BR')
  })
}

/** Folder of a quick chat: the project's main checkout as git reports it, else the stored repo path. */
export function quickChatPath(project: Project, worktrees: Worktree[] | undefined): string {
  return worktrees?.find((w) => w.isMain)?.path ?? project.repoPath
}
