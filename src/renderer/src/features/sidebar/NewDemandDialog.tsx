import { type ReactNode, useState } from 'react'
import type { Project } from '@shared/types'
import { slugify } from '@shared/slug'
import { Button, Dialog, ErrorNote, Field, inputClass } from '../../components/ui'
import { call, errorText, useQuery } from '../../lib/api'
import { homePath } from '../../lib/format'
import { useStore } from '../../store'
import { openTerminal } from '../terminal/actions'
import { reloadProjects } from './Sidebar'

export function NewDemandDialog({ project, onClose }: { project: Project; onClose: () => void }): ReactNode {
  const [title, setTitle] = useState('')
  const [base, setBase] = useState('')
  const [startClaude, setStartClaude] = useState(() => useStore.getState().prefs.openClaudeOnCreate)
  const [isolated, setIsolated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const refs = useQuery(() => call('worktrees:refs', project.id), [project.id])
  const slug = title.trim() ? slugify(title) : ''
  const parent = project.repoPath.split('/').slice(0, -1).join('/')

  async function create(): Promise<void> {
    if (!title.trim()) return
    setBusy(true)
    setError(null)
    try {
      const wt = await call('worktrees:create', project.id, title.trim(), base.trim() || undefined, isolated)
      await reloadProjects()
      useStore.getState().setView({ kind: 'worktree', path: wt.path })
      if (startClaude) await openTerminal(wt.path, 'new')
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Nova demanda em ${project.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={!slug || busy} onClick={create}>
            {busy ? 'Criando…' : 'Criar demanda'}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <Field
          label="O que vai ser feito"
          hint={
            slug ? (
              isolated ? (
                <>
                  Branch <span className="font-mono text-ink-muted">{slug}</span> em{' '}
                  <span className="font-mono">{homePath(`${parent}/.iaide-worktrees/${project.name}/${slug.replace(/\//g, '-')}`)}</span>
                </>
              ) : (
                <>
                  Branch <span className="font-mono text-ink-muted">{slug}</span> no próprio repositório (checkout, sem pasta nova)
                </>
              )
            ) : (
              'Vira o nome da branch.'
            )
          }
        >
          <input autoFocus className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Corrigir cálculo de frete" />
        </Field>
        <Field
          label="Partir de"
          hint={
            base.trim() && refs.data && !refs.data.includes(base.trim())
              ? 'Ref não listada — o git tenta resolver (tag, SHA…).'
              : 'Digite para filtrar. Vazio parte do HEAD atual.'
          }
        >
          <input
            className={`${inputClass} font-mono`}
            list="new-demand-refs"
            value={base}
            onChange={(e) => setBase(e.target.value)}
            placeholder="HEAD atual do repositório"
            spellCheck={false}
            autoComplete="off"
          />
          <datalist id="new-demand-refs">
            {(refs.data ?? []).map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </Field>
        <label className="mb-2 flex items-start gap-2 text-xs text-ink-muted">
          <input type="checkbox" className="mt-0.5" checked={isolated} onChange={(e) => setIsolated(e.target.checked)} />
          <span>
            Worktree isolada, para trabalhar em paralelo
            <span className="block text-2xs text-ink-faint">
              Cria uma pasta temporária, apagada sozinha quando tudo estiver commitado e os terminais dela forem fechados. A branch fica.
            </span>
          </span>
        </label>
        <label className="flex items-center gap-2 text-xs text-ink-muted">
          <input type="checkbox" checked={startClaude} onChange={(e) => setStartClaude(e.target.checked)} />
          Abrir o Claude na worktree ao criar
        </label>
        {error && (
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
      </form>
    </Dialog>
  )
}
