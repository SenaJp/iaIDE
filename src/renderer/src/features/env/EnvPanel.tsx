import clsx from 'clsx'
import { Eye, EyeOff, FilePlus2, Plus, RotateCw, Trash2, TriangleAlert } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import {
  type EnvDoc,
  addVar,
  duplicateKeys,
  envProblem,
  addedIndex,
  isEnvFileName,
  isValidKey,
  maskedLabel,
  parseEnv,
  removeLine,
  restoreEol,
  revealedAfterRemove,
  serializeEnv,
  setVar
} from '@shared/env'
import type { EnvFileContent } from '@shared/types'
import { Button, Dialog, Empty, ErrorNote, Field, IconButton, inputClass } from '../../components/ui'
import { call, errorText, useQuery } from '../../lib/api'

type Mode = 'table' | 'text'

/** Edit the `.env*` files at the root of one worktree. Values stay masked until revealed one by one. */
export function EnvPanel({ cwd }: { cwd: string }): ReactNode {
  const files = useQuery(() => call('env:list', cwd), [cwd])
  const copyable = useQuery(() => call('env:copyable', cwd), [cwd])
  const [name, setName] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<EnvFileContent | null>(null)
  const [doc, setDoc] = useState<EnvDoc | null>(null)
  const [raw, setRaw] = useState('')
  const [mode, setMode] = useState<Mode>('table')
  const [revealed, setRevealed] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  // The textarea hands back LF only; the file's own line endings go back on before comparing or saving.
  const rawText = loaded ? restoreEol(raw, loaded.text) : raw
  const text = mode === 'text' ? rawText : doc ? serializeEnv(doc) : ''
  const dirty = loaded !== null && text !== loaded.text
  const list = files.data ?? []
  const current = list.find((f) => f.name === name) ?? null

  const load = useCallback(
    async (n: string): Promise<void> => {
      setError(null)
      try {
        const c = await call('env:read', cwd, n)
        setName(n)
        setLoaded(c)
        setDoc(parseEnv(c.text))
        setRaw(c.text)
        setRevealed(new Set())
      } catch (e) {
        setError(errorText(e))
      }
    },
    [cwd]
  )

  // Open the first file once the list arrives, and fall back when the open one disappears.
  useEffect(() => {
    if (!files.data) return
    if (name && files.data.some((f) => f.name === name)) return
    if (files.data[0]) void load(files.data[0].name)
    else {
      setName(null)
      setLoaded(null)
      setDoc(null)
    }
  }, [files.data, name, load])

  async function confirmDiscard(): Promise<boolean> {
    return !dirty || call('dialog:confirm', 'Descartar alterações?', `As alterações em ${name} ainda não foram salvas.`, 'Descartar')
  }

  async function pick(n: string): Promise<void> {
    if (n !== name && (await confirmDiscard())) await load(n)
  }

  async function reload(): Promise<void> {
    if (!(await confirmDiscard())) return
    files.reload()
    copyable.reload()
    if (name) await load(name)
  }

  function switchMode(m: Mode): void {
    if (m === mode) return
    if (m === 'text') setRaw(doc ? serializeEnv(doc) : '')
    else {
      setDoc(parseEnv(rawText))
      setRevealed(new Set())
    }
    setMode(m)
  }

  async function save(): Promise<void> {
    if (!name || !loaded) return
    setBusy(true)
    setError(null)
    try {
      const c = await call('env:write', cwd, name, text, loaded.mtimeMs)
      setLoaded(c)
      if (mode === 'text') setDoc(parseEnv(c.text))
      files.reload()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  function discard(): void {
    if (!loaded) return
    setDoc(parseEnv(loaded.text))
    setRaw(loaded.text)
    setRevealed(new Set())
  }

  async function created(n: string): Promise<void> {
    setCreating(false)
    files.reload()
    copyable.reload()
    await load(n)
  }

  async function copyFromMain(n: string): Promise<void> {
    if (!(await confirmDiscard())) return
    setError(null)
    try {
      await call('env:copyFromMain', cwd, n)
      await created(n)
    } catch (e) {
      setError(errorText(e))
    }
  }

  const copyActions = (copyable.data ?? []).map((n) => (
    <Button key={n} size="sm" onClick={() => copyFromMain(n)}>
      Copiar {n} do principal
    </Button>
  ))

  if (files.error) return <div className="p-4"><ErrorNote>{files.error}</ErrorNote></div>
  if (!files.data) return null

  if (!list.length) {
    return (
      <>
        <Empty
          title="Nenhum .env neste worktree"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
                <FilePlus2 size={13} /> Criar arquivo
              </Button>
              {copyActions}
            </div>
          }
        >
          Os arquivos <span className="font-mono">.env*</span> da raiz de <span className="font-mono">{cwd.split('/').pop()}</span> aparecem aqui.
        </Empty>
        {error && <div className="px-4"><ErrorNote>{error}</ErrorNote></div>}
        {creating && <NewFileDialog cwd={cwd} taken={[]} onClose={() => setCreating(false)} onCreated={created} />}
      </>
    )
  }

  const problem = mode === 'table' && doc ? envProblem(doc) : null
  const dups = mode === 'table' && doc ? duplicateKeys(doc) : new Set<string>()

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-end gap-1 border-b border-line pr-2">
        <div role="tablist" className="flex min-w-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden px-3">
          {list.map((f) => (
            <button
              key={f.name}
              role="tab"
              aria-selected={f.name === name}
              onClick={() => pick(f.name)}
              className={clsx(
                '-mb-px shrink-0 border-b-2 pb-1.5 pt-2 font-mono text-xs',
                f.name === name ? 'border-ink text-ink' : 'border-transparent text-ink-muted hover:text-ink'
              )}
            >
              {f.name}
            </button>
          ))}
        </div>
        <div className="flex pb-1">
          <IconButton label="Novo arquivo .env" onClick={() => setCreating(true)}>
            <FilePlus2 size={14} />
          </IconButton>
          <IconButton label="Recarregar do disco" onClick={reload}>
            <RotateCw size={13} />
          </IconButton>
        </div>
      </div>

      <div className="flex items-center gap-2 px-3 py-2">
        <div className="flex rounded-[5px] bg-raised p-0.5 text-xs">
          {(['table', 'text'] as const).map((m) => (
            <button
              key={m}
              onClick={() => switchMode(m)}
              className={clsx('rounded-[4px] px-2 py-0.5', m === mode ? 'bg-panel text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
            >
              {m === 'table' ? 'Tabela' : 'Texto'}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        {dirty && (
          <Button size="sm" variant="ghost" onClick={discard} disabled={busy}>
            Descartar
          </Button>
        )}
        <Button size="sm" variant="primary" onClick={save} disabled={!dirty || busy || problem !== null}>
          {busy ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>

      {current?.tracked && (
        <p className="mx-3 mb-2 flex items-start gap-1.5 rounded-[4px] bg-wait/10 px-2 py-1.5 text-2xs text-wait">
          <TriangleAlert size={12} className="mt-px shrink-0" />
          {current.name} é versionado no git: o que for salvo aqui vai para o repositório no próximo commit.
        </p>
      )}
      {copyActions.length > 0 && (
        <div className="mx-3 mb-2 flex flex-wrap items-center gap-1.5 text-2xs text-ink-muted">
          Só no worktree principal: {copyActions}
        </div>
      )}
      {(error || problem) && (
        <div className="mx-3 mb-2">
          <ErrorNote>{error ?? problem}</ErrorNote>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {mode === 'text' ? (
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            spellCheck={false}
            className="selectable h-full min-h-60 w-full resize-none rounded-[5px] border border-line bg-ground p-2.5 font-mono text-xs leading-5 text-ink focus:border-focus focus:outline-none"
          />
        ) : doc ? (
          <VarTable
            doc={doc}
            dups={dups}
            revealed={revealed}
            onChange={setDoc}
            onReveal={setRevealed}
          />
        ) : null}
      </div>
      {creating && <NewFileDialog cwd={cwd} taken={list.map((f) => f.name)} onClose={() => setCreating(false)} onCreated={created} />}
    </div>
  )
}

function VarTable({
  doc,
  dups,
  revealed,
  onChange,
  onReveal
}: {
  doc: EnvDoc
  dups: Set<string>
  revealed: Set<number>
  onChange: (d: EnvDoc) => void
  onReveal: (r: Set<number>) => void
}): ReactNode {
  const rows = doc.lines.flatMap((l, i) => (l.kind === 'var' ? [{ l, i }] : []))
  const comments = doc.lines.filter((l) => l.kind === 'other' && l.raw.trim() !== '').length
  const allShown = rows.length > 0 && rows.every((r) => revealed.has(r.i))

  const toggle = (i: number, on: boolean): void => {
    const n = new Set(revealed)
    if (on) n.add(i)
    else n.delete(i)
    onReveal(n)
  }

  function add(): void {
    const next = addVar(doc, '', '')
    onChange(next)
    // The new row starts revealed: there is nothing secret in it yet.
    onReveal(new Set(revealed).add(addedIndex(doc)))
  }

  function remove(index: number): void {
    onChange(removeLine(doc, index))
    onReveal(revealedAfterRemove(revealed, index))
  }

  return (
    <div>
      {rows.length > 0 && (
        <div className="mb-1 flex items-center justify-between text-2xs text-ink-faint">
          <span className="num">{rows.length} variáveis</span>
          <button className="hover:text-ink" onClick={() => onReveal(allShown ? new Set() : new Set(rows.map((r) => r.i)))}>
            {allShown ? 'Ocultar todos' : 'Mostrar todos'}
          </button>
        </div>
      )}
      <ul className="flex flex-col gap-1">
        {rows.map(({ l, i }) => {
          if (l.kind !== 'var') return null
          const shown = revealed.has(i)
          const bad = !isValidKey(l.key)
          return (
            <li key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto_auto] items-center gap-1">
              <input
                value={l.key}
                placeholder="NOME"
                spellCheck={false}
                onChange={(e) => onChange(setVar(doc, i, { key: e.target.value }))}
                title={dups.has(l.key) ? 'Nome repetido no arquivo' : undefined}
                className={clsx(inputClass, 'h-7 font-mono text-xs', (bad || dups.has(l.key)) && l.key !== '' && 'border-err/60', bad && l.key === '' && 'border-wait/60')}
              />
              {shown ? (
                <input
                  value={l.value}
                  placeholder="valor"
                  spellCheck={false}
                  onChange={(e) => onChange(setVar(doc, i, { value: e.target.value }))}
                  className={clsx(inputClass, 'h-7 font-mono text-xs')}
                />
              ) : (
                <button
                  onClick={() => toggle(i, true)}
                  title="Clique para mostrar"
                  className="h-7 min-w-0 truncate rounded-[5px] border border-line-soft bg-ground px-2.5 text-left font-mono text-xs text-ink-faint"
                >
                  <span className={clsx(l.value === '' && 'italic')}>{maskedLabel(l.value)}</span>
                </button>
              )}
              <IconButton label={shown ? 'Ocultar valor' : 'Mostrar valor'} onClick={() => toggle(i, !shown)}>
                {shown ? <EyeOff size={13} /> : <Eye size={13} />}
              </IconButton>
              <IconButton label={`Remover ${l.key || 'variável'}`} onClick={() => remove(i)}>
                <Trash2 size={13} />
              </IconButton>
            </li>
          )
        })}
      </ul>
      <Button size="sm" variant="ghost" className="mt-2" onClick={add}>
        <Plus size={13} /> Adicionar variável
      </Button>
      {comments > 0 && <p className="mt-2 text-2xs text-ink-faint">{comments} linha(s) de comentário preservadas; edite-as no modo Texto.</p>}
    </div>
  )
}

function NewFileDialog({
  cwd,
  taken,
  onClose,
  onCreated
}: {
  cwd: string
  taken: string[]
  onClose: () => void
  onCreated: (name: string) => void
}): ReactNode {
  const [n, setN] = useState(taken.includes('.env') ? '.env.local' : '.env')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const invalid = !isEnvFileName(n) ? 'Use .env ou .env.<nome>' : taken.includes(n) ? `${n} já existe` : null

  async function create(): Promise<void> {
    if (invalid) return
    setBusy(true)
    setError(null)
    try {
      await call('env:write', cwd, n, '', null)
      onCreated(n)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Novo arquivo de ambiente"
      width={380}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={busy || invalid !== null} onClick={create}>
            Criar
          </Button>
        </>
      }
    >
      <Field label="Nome do arquivo" hint={invalid ?? 'Criado na raiz do worktree, visível só para você (permissão 600).'}>
        <input
          autoFocus
          value={n}
          spellCheck={false}
          onChange={(e) => setN(e.target.value.trim())}
          onKeyDown={(e) => e.key === 'Enter' && create()}
          className={clsx(inputClass, 'font-mono')}
        />
      </Field>
      {error && <ErrorNote>{error}</ErrorNote>}
    </Dialog>
  )
}
