import type { Project } from '@shared/types'

/** What `pinProject` reads and writes; injected so the action runs without `window` (and in tests). */
export interface PinDeps {
  getProjects: () => Project[]
  setProjects: (projects: Project[]) => void
  save: (id: string, pinned: boolean) => Promise<void>
  reload: () => Promise<void>
  now: () => number
}

/** What the project's "Fixar no topo"/"Desafixar" control (menu or hover) asks for: the opposite of its pin. */
export function pinTarget(project: Project): boolean {
  return project.pinnedAt === null
}

// Optimistic, like the project color: the row moves at once, main stores its own timestamp.
export async function pinProject(id: string, pinned: boolean, deps: PinDeps): Promise<void> {
  deps.setProjects(deps.getProjects().map((p) => (p.id === id ? { ...p, pinnedAt: pinned ? deps.now() : null } : p)))
  try {
    await deps.save(id, pinned)
  } catch (e) {
    // Not saved (e.g. a stale main process): show the persisted state instead of a pin that would vanish.
    console.error('[projects] pin não salvo', e)
    await deps.reload()
  }
}
