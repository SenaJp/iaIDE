import clsx from 'clsx'
import { SmilePlus } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { PROJECT_COLORS } from '@shared/menus'
import { EMOJI_GRID, normalizeEmoji } from '@shared/projectBadge'
import type { Project } from '@shared/types'
import { inputClass } from '../../components/ui'
import { call } from '../../lib/api'
import { useStore } from '../../store'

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

function setProjectEmoji(project: Project, emoji: string | null, reload: () => Promise<void>): void {
  patchProject(project.id, { emoji })
  call('projects:setEmoji', project.id, emoji).catch((e) => {
    console.error('[projects] emoji não salvo', e)
    void reload()
  })
}

/** Emoji slot left of the project name; click opens "Aparência" with the plate color and the emoji. */
export function ProjectAppearance({ project, reload }: { project: Project; reload: () => Promise<void> }): ReactNode {
  const [open, setOpen] = useState(false)
  const [other, setOther] = useState('')
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = (): void => {
    setOpen(false)
    setOther('')
    setError(null)
  }
  const color = (c: string | null): void => setProjectColor(project, c, reload)
  const emoji = (e: string | null): void => {
    setProjectEmoji(project, e, reload)
    close()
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
        onClick={() => (open ? close() : setOpen(true))}
        className="flex size-[22px] items-center justify-center rounded-[5px] transition-colors hover:bg-black/15"
      >
        {project.emoji ? (
          <span className="text-[15px] leading-none" aria-hidden>
            {project.emoji}
          </span>
        ) : (
          <SmilePlus size={13} className={clsx('opacity-60', !open && 'opacity-0 group-hover:opacity-60')} />
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Aparência do projeto"
          className="absolute top-7 left-0 z-40 w-[244px] rounded-[7px] border border-line bg-popover p-2.5 text-ink shadow-lg shadow-black/30"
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
        </div>
      )}
    </div>
  )
}
