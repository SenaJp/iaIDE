import clsx from 'clsx'
import { SmilePlus } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PROJECT_COLORS } from '@shared/menus'
import { EMOJI_GRID, normalizeEmoji } from '@shared/projectBadge'
import type { Project } from '@shared/types'
import { inputClass } from '../../components/ui'
import { call } from '../../lib/api'
import { useStore } from '../../store'
import { type EmojiDeps, saveProjectEmoji } from './projectEmoji'

const WIDTH = 256

function patchProject(id: string, patch: Partial<Project>): void {
  const s = useStore.getState()
  s.setProjects(s.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)))
}

// Optimistic: a single UPDATE in main, no project/worktree reload (the custom picker fires on every drag).
export function setProjectColor(project: Project, color: string | null, reload: () => Promise<void>): void {
  patchProject(project.id, { color })
  call('projects:setColor', project.id, color).catch((e) => {
    // Not saved (e.g. a stale main process): show the persisted state instead of a color that would vanish.
    console.error('[projects] cor não salva', e)
    void reload()
  })
}

const emojiDeps = (reload: () => Promise<void>): EmojiDeps => ({
  getProjects: () => useStore.getState().projects,
  setProjects: (l) => useStore.getState().setProjects(l),
  save: (id, emoji) => call('projects:setEmoji', id, emoji),
  reload
})

/** Emoji slot left of the project name; click opens "Aparência" with the plate color and the emoji. */
export function ProjectAppearance({ project, reload }: { project: Project; reload: () => Promise<void> }): ReactNode {
  // Fixed position from the button, in a portal on <body>: no ancestor (the sidebar's scroll, a filter or transform
  // on the row) can clip it or make `fixed` relative to itself.
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const open = pos !== null
  const [other, setOther] = useState('')
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !popRef.current?.contains(t)) close()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function close(): void {
    setPos(null)
    setOther('')
    setError(null)
  }
  function toggle(el: HTMLElement): void {
    if (open) return close()
    setError(null)
    const r = el.getBoundingClientRect()
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left - 4, window.innerWidth - WIDTH - 8)) })
  }
  const color = (c: string | null): void => setProjectColor(project, c, reload)
  // The popover stays open until main answers, so a refusal ("Emoji inválido") shows in it.
  const emoji = (e: string | null): void => {
    setError(null)
    void saveProjectEmoji(project.id, e, emojiDeps(reload)).then((err) => (err ? setError(err) : close()))
  }
  function submitOther(): void {
    const e = normalizeEmoji(other)
    if (!e) return setError('Use um emoji')
    emoji(e)
  }

  return (
    <div ref={ref} className="relative flex shrink-0 items-center">
      <button
        aria-label="Aparência do projeto"
        title="Aparência do projeto"
        onClick={(e) => toggle(e.currentTarget)}
        className="flex size-[22px] items-center justify-center rounded-[5px] transition-colors hover:bg-black/15"
      >
        {project.emoji ? (
          <span className="text-[15px] leading-none" aria-hidden>
            {project.emoji}
          </span>
        ) : (
          <SmilePlus size={13} className={open ? 'opacity-60' : 'opacity-0 group-hover:opacity-60'} />
        )}
      </button>
      {pos &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label="Aparência do projeto"
            className="fixed z-50 rounded-[7px] border border-line bg-popover p-2.5 text-ink shadow-lg shadow-black/30"
            style={{ top: pos.top, left: pos.left, width: WIDTH }}
          >
            <p className="mb-1.5 text-2xs font-medium text-ink-faint">Cor da placa</p>
            <div className="grid grid-cols-8 gap-1">
              {PROJECT_COLORS.map(({ hex: c, name }) => (
                <button
                  key={c}
                  aria-label={`Usar ${name}`}
                  title={name}
                  onClick={() => color(c)}
                  className={clsx('h-6 rounded-[4px] transition-transform hover:scale-110', project.color === c && 'ring-2 ring-ink ring-offset-2 ring-offset-popover')}
                  style={{ background: c }}
                />
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-2xs">
              <label className="flex cursor-pointer items-center gap-1.5 text-ink-muted hover:text-ink">
                <input
                  type="color"
                  className="size-4 cursor-pointer rounded-[3px] border-0 bg-transparent p-0"
                  value={project.color ?? '#8593a3'}
                  onChange={(e) => color(e.target.value)}
                />
                Personalizada
              </label>
              {project.color && (
                <button className="text-ink-faint hover:text-ink" onClick={() => color(null)}>
                  Sem cor
                </button>
              )}
            </div>

            <p className="mt-3 mb-1.5 border-t border-line-soft pt-2.5 text-2xs font-medium text-ink-faint">Emoji</p>
            <div className="grid grid-cols-8 gap-0.5">
              {EMOJI_GRID.map((e) => (
                <button
                  key={e}
                  aria-label={`Usar ${e}`}
                  onClick={() => emoji(e)}
                  className={clsx('flex h-7 items-center justify-center rounded-[4px] text-[16px] leading-none hover:bg-raised', project.emoji === e && 'bg-raised ring-1 ring-line')}
                >
                  {e}
                </button>
              ))}
            </div>
            <form
              className="mt-2 flex items-center gap-1.5"
              onSubmit={(ev) => {
                ev.preventDefault()
                submitOther()
              }}
            >
              <input
                aria-label="Outro emoji"
                value={other}
                onChange={(e) => {
                  setOther(e.target.value)
                  setError(null)
                }}
                placeholder="Outro: cole ou ⌃⌘Espaço"
                className={clsx(inputClass, 'h-7 min-w-0 flex-1 text-xs')}
              />
              {project.emoji && (
                <button type="button" className="shrink-0 text-2xs text-ink-faint hover:text-ink" onClick={() => emoji(null)}>
                  Sem emoji
                </button>
              )}
            </form>
            {error && <p className="mt-1 text-2xs text-err">{error}</p>}
          </div>,
          document.body
        )}
    </div>
  )
}
