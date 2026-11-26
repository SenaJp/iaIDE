import { errorText } from '@shared/errors'
import type { Project } from '@shared/types'

/** What `saveProjectEmoji` reads and writes; injected so the action runs without `window` (and in tests). */
export interface EmojiDeps {
  getProjects: () => Project[]
  setProjects: (projects: Project[]) => void
  save: (id: string, emoji: string | null) => Promise<void>
  reload: () => Promise<void>
}

/**
 * Optimistic: the emoji shows at once. When main refuses it ("Emoji inválido"), the previous one shows again and
 * main's message comes back for the popover; null when saved.
 */
export async function saveProjectEmoji(id: string, emoji: string | null, deps: EmojiDeps): Promise<string | null> {
  const patch = (value: string | null): void => deps.setProjects(deps.getProjects().map((p) => (p.id === id ? { ...p, emoji: value } : p)))
  const previous = deps.getProjects().find((p) => p.id === id)?.emoji ?? null
  patch(emoji)
  try {
    await deps.save(id, emoji)
    return null
  } catch (e) {
    console.error('[projects] emoji não salvo', e)
    patch(previous)
    await deps.reload()
    return errorText(e)
  }
}
