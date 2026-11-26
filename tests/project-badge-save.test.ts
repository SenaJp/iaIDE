import { describe, expect, it } from 'vitest'
import { saveProjectEmoji, type EmojiDeps } from '../src/renderer/src/features/sidebar/projectEmoji'
import type { Project } from '../src/shared/types'

const proj = (id: string, emoji: string | null): Project => ({ id, name: id, repoPath: `/r/${id}`, createdAt: 0, color: null, pinnedAt: null, emoji, principalBranch: null })

/** A store and a disk: `save` writes the disk or rejects the way an IPC call to a refusing main does. */
function harness(initial: Project[], refuse?: string): { deps: EmojiDeps; store: () => Project[]; disk: () => Project[] } {
  let store = initial
  let disk = initial
  const deps: EmojiDeps = {
    getProjects: () => store,
    setProjects: (l) => {
      store = l
    },
    save: async (id, emoji) => {
      if (refuse) throw new Error(`Error invoking remote method 'projects:setEmoji': Error: ${refuse}`)
      disk = disk.map((p) => (p.id === id ? { ...p, emoji } : p))
    },
    reload: async () => {
      store = disk
    }
  }
  return { deps, store: () => store, disk: () => disk }
}

const emojiOf = (l: Project[], id: string): string | null | undefined => l.find((p) => p.id === id)?.emoji

describe('saving a project emoji', () => {
  it('a refused emoji returns main message and shows the previous one', async () => {
    const h = harness([proj('a', '🎨'), proj('b', null)], 'Emoji inválido')
    const done = saveProjectEmoji('a', '🚀', h.deps)
    // Optimistic until main answers.
    expect(emojiOf(h.store(), 'a')).toBe('🚀')
    // The popover shows main's own message, without the IPC prefix.
    expect(await done).toBe('Emoji inválido')
    expect(emojiOf(h.store(), 'a')).toBe('🎨')
    expect(emojiOf(h.store(), 'b')).toBeNull()
    expect(emojiOf(h.disk(), 'a')).toBe('🎨')
  })

  it('a saved emoji returns no message', async () => {
    const h = harness([proj('a', null)])
    expect(await saveProjectEmoji('a', '🚀', h.deps)).toBeNull()
    expect(emojiOf(h.store(), 'a')).toBe('🚀')
    expect(emojiOf(h.disk(), 'a')).toBe('🚀')
  })
})
