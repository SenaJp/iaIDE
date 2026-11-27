// Which sidebar projects and chat lists are collapsed, kept in `Preferences` so they survive a restart. Pure rules (the renderer has no DOM tests).
import type { Preferences, SidebarSection } from './types'

export const COLLAPSE_ALL = 'Recolher tudo'
export const EXPAND_ALL = 'Expandir tudo'

const without = (list: string[], item: string): string[] => list.filter((x) => x !== item)

/** A project shows its worktrees unless it was collapsed. */
export function projectOpen(prefs: Preferences, id: string): boolean {
  return !prefs.collapsedProjects.includes(id)
}

/** A worktree shows its chat cards unless they were collapsed. */
export function chatsOpen(prefs: Preferences, path: string): boolean {
  return !prefs.collapsedChats.includes(path)
}

/** A sidebar section shows its list unless it was minimized; its header always shows. */
export function sectionOpen(prefs: Preferences, section: SidebarSection): boolean {
  return !prefs.collapsedSections.includes(section)
}

/** A click on a section title: that section flips, everything else kept. */
export function withSectionToggled(prefs: Preferences, section: SidebarSection): Preferences {
  const rest = prefs.collapsedSections.filter((s) => s !== section)
  return { ...prefs, collapsedSections: sectionOpen(prefs, section) ? [...rest, section] : rest }
}

/** One project opened or collapsed by hand; the rest kept. */
export function withProjectOpen(prefs: Preferences, id: string, open: boolean): Preferences {
  const rest = without(prefs.collapsedProjects, id)
  return { ...prefs, collapsedProjects: open ? rest : [...rest, id] }
}

/** A click on a worktree row: the one on screen (`viewing`) flips its chats; any other opens with its chats shown. */
export function afterWorktreeClick(prefs: Preferences, path: string, viewing: string | null): Preferences {
  const rest = without(prefs.collapsedChats, path)
  const collapse = path === viewing && chatsOpen(prefs, path)
  return { ...prefs, collapsedChats: collapse ? [...rest, path] : rest }
}

/** A click on a worktree row given what is on screen: the next preferences, or `null` when its chats stay as they are. */
export function worktreeClick(s: { prefs: Preferences; view: { kind: string; path?: string } }, path: string): Preferences | null {
  const viewing = s.view.kind === 'worktree' ? (s.view.path ?? null) : null
  const next = afterWorktreeClick(s.prefs, path, viewing)
  return chatsOpen(next, path) === chatsOpen(s.prefs, path) ? null : next
}

/** `title` of a worktree row: what a click does to the open one's chats; none for the others. */
export function worktreeHint(prefs: Preferences, path: string, active: boolean): string | undefined {
  if (!active) return undefined
  return chatsOpen(prefs, path) ? 'Clique de novo para recolher as conversas' : 'Clique de novo para mostrar as conversas'
}

/** Label of the button next to the eye: collapse while any of `projectIds` is open, expand when all are collapsed; no button without projects. */
export function collapseAllLabel(prefs: Preferences, projectIds: string[]): string | null {
  if (!projectIds.length) return null
  return projectIds.some((id) => projectOpen(prefs, id)) ? COLLAPSE_ALL : EXPAND_ALL
}

/** The button next to the eye (and ⌘⇧E): collapse every project and every worktree's chats, or, with all projects collapsed, expand both. */
export function withAllToggled(prefs: Preferences, projectIds: string[], worktreePaths: string[]): Preferences {
  return collapseAllLabel(prefs, projectIds) === COLLAPSE_ALL
    ? { ...prefs, collapsedProjects: [...projectIds], collapsedChats: [...worktreePaths] }
    : { ...prefs, collapsedProjects: [], collapsedChats: [] }
}

/** The button next to the eye and ⌘⇧E on the sidebar's state: every registered project and every listed worktree, whatever the eye filter hides. */
export function allToggled(s: { prefs: Preferences; projects: { id: string }[]; worktrees: Record<string, { path: string }[]> }): Preferences {
  const paths = Object.values(s.worktrees).flatMap((l) => l.map((w) => w.path))
  return withAllToggled(s.prefs, s.projects.map((p) => p.id), paths)
}
