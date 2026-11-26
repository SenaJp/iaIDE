import { type ReactNode, useState } from 'react'
import { automaticLabel } from '@shared/principalBranch'
import type { Project } from '@shared/types'
import { Button, Dialog, ErrorNote, Field, inputClass } from '../../components/ui'
import { call, errorText, useQuery } from '../../lib/api'
import { useStore } from '../../store'
import { reloadProjects } from './Sidebar'

export function PrincipalBranchDialog({ project, onClose }: { project: Project; onClose: () => void }): ReactNode {
  const detected = useStore((s) => s.principals[project.id]?.detected ?? null)
  const [automatic, setAutomatic] = useState(project.principalBranch === null)
  const [branch, setBranch] = useState(project.principalBranch ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const branches = useQuery(() => call('worktrees:branches', project.id), [project.id])

  async function save(): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      await call('projects:setPrincipal', project.id, automatic ? null : branch.trim())
      await reloadProjects()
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
      title={`Branch principal de ${project.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={busy || (!automatic && !branch.trim())} onClick={save}>
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="mb-3 flex items-start gap-2 text-xs text-ink-muted">
          <input type="radio" className="mt-0.5" checked={automatic} onChange={() => setAutomatic(true)} />
          <span>
            {automaticLabel(detected)}
            <span className="block text-2xs text-ink-faint">origin/HEAD, senão main, senão master.</span>
          </span>
        </label>
        <label className="mb-2 flex items-center gap-2 text-xs text-ink-muted">
          <input type="radio" checked={!automatic} onChange={() => setAutomatic(false)} />
          Escolher uma branch local
        </label>
        <Field label="Branch" hint="Fica no topo do projeto, com o selo “principal”.">
          <input
            className={`${inputClass} font-mono`}
            list="principal-branches"
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value)
              setAutomatic(false)
            }}
            placeholder="Ex.: master"
            spellCheck={false}
            autoComplete="off"
          />
          <datalist id="principal-branches">
            {(branches.data ?? []).map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </Field>
        {error && (
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
      </form>
    </Dialog>
  )
}
