import { GitBranch } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  type CleanupPreview,
  type CleanupResult,
  type CleanupSkip,
  chatTarget,
  cleanBlocked,
  openTabSessions,
  parseCleanupDays,
  pendingSessions
} from '@shared/cleanup'
import { Button, Dialog, ErrorNote } from '../../components/ui'
import { call, errorText } from '../../lib/api'
import { useStore } from '../../store'
import { notifySkipped, openAttentionChat } from '../notifications/useAttention'
import { savePrefs } from '../settings/PreferencesView'

const DEBOUNCE_MS = 300

const pending = (): Record<string, 'waiting' | 'unread'> => {
  const s = useStore.getState()
  return pendingSessions(s.live, s.seen)
}

/** Every chat tab on screen, its Claude process running or not. */
const tabs = (): string[] => openTabSessions(useStore.getState().terminals)

/** "Limpar conversas e worktrees antigas": the days field with a live preview, then what was cleaned and what stayed. */
export function CleanupDialog({ onClose }: { onClose: () => void }): ReactNode {
  const [text, setText] = useState(() => String(useStore.getState().prefs.cleanupDays))
  const [preview, setPreview] = useState<CleanupPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<CleanupResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const parsed = parseCleanupDays(text)
  const days = parsed.ok ? parsed.days : null
  const first = useRef(true)

  useEffect(() => {
    if (days === null) return
    let stale = false
    setLoading(true)
    const delay = first.current ? 0 : DEBOUNCE_MS
    first.current = false
    const timer = setTimeout(() => {
      const prefs = useStore.getState().prefs
      if (prefs.cleanupDays !== days) void savePrefs({ ...prefs, cleanupDays: days })
      call('cleanup:preview', days, pending(), tabs())
        .then((p) => {
          if (stale) return
          setPreview(p)
          setError(null)
        })
        .catch((e) => !stale && setError(errorText(e)))
        .finally(() => !stale && setLoading(false))
    }, delay)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [days])

  async function clean(): Promise<void> {
    if (days === null) return
    setBusy(true)
    setError(null)
    try {
      const r = await call('cleanup:run', days, pending(), tabs())
      setResult(r)
      notifySkipped(r)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const close = (): void => {
    if (!busy) onClose()
  }

  if (result) return <ResultDialog result={result} onClose={onClose} />

  const blocked = cleanBlocked({ valid: parsed.ok, loading, preview })
  return (
    <Dialog
      open
      onClose={close}
      title="Limpar conversas e worktrees antigas"
      width={520}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" disabled={busy || blocked} onClick={() => void clean()}>
            {busy ? 'Limpando…' : 'Limpar'}
          </Button>
        </>
      }
    >
      <label className="flex items-center gap-2 text-[13px]">
        Mais de
        <input
          type="text"
          inputMode="numeric"
          aria-label="Dias"
          autoFocus
          value={text}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          className="num h-6 w-16 rounded-[4px] border border-line bg-ground px-1.5 text-ink outline-none focus:border-focus"
        />
        dias
      </label>
      {!parsed.ok && <p className="mt-1.5 text-xs text-err">{parsed.error}</p>}
      <p className="mt-1.5 text-2xs text-ink-faint">De todos os projetos. Conversas fixadas, com aba aberta ou aguardando você ficam.</p>

      {preview && (
        <div className={loading || !parsed.ok ? 'mt-4 opacity-50' : 'mt-4'}>
          <p className="text-[13px] text-ink">
            <span className="num">{preview.chats.length}</span> conversa(s) vão para a Lixeira
          </p>
          <WorktreeList title="Worktrees que saem" empty="Nenhuma worktree para remover" items={preview.remove} />
          {preview.skipped.length > 0 && (
            <WorktreeList title="Worktrees que ficam" items={preview.skipped} aside={(w) => <Reason text={w.reason} />} />
          )}
        </div>
      )}
      {!preview && loading && <p className="mt-4 text-xs text-ink-faint">Calculando…</p>}
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </Dialog>
  )
}

function ResultDialog({ result, onClose }: { result: CleanupResult; onClose: () => void }): ReactNode {
  function open(w: CleanupSkip): void {
    const t = chatTarget(w.latestChat, w.path)
    if (t.kind === 'chat') openAttentionChat(t.sessionId, w.path)
    else useStore.getState().setView({ kind: 'worktree', path: t.path })
    onClose()
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title="Limpeza concluída"
      width={520}
      footer={
        <Button variant="primary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <p className="text-[13px] text-ink">
        <span className="num">{result.trashedChats}</span> conversa(s) na Lixeira
      </p>
      <p className="text-[13px] text-ink">
        <span className="num">{result.removed.length}</span> worktree(s) removida(s)
      </p>
      {result.skipped.length > 0 && (
        <WorktreeList
          title="Não foram apagadas"
          items={result.skipped}
          aside={(w) => (
            <>
              <Reason text={w.reason} />
              <Button size="sm" onClick={() => open(w)}>
                Abrir chat
              </Button>
            </>
          )}
        />
      )}
    </Dialog>
  )
}

interface Row {
  path: string
  title: string
  branch: string | null
  projectName: string
}

function WorktreeList<T extends Row>({ title, items, empty, aside }: { title: string; items: T[]; empty?: string; aside?: (w: T) => ReactNode }): ReactNode {
  return (
    <section className="mt-4">
      <h3 className="mb-1.5 text-2xs font-medium tracking-wide text-ink-faint uppercase">
        {title} <span className="num">({items.length})</span>
      </h3>
      {items.length === 0 ? (
        <p className="text-xs text-ink-faint">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((w) => (
            <li key={w.path} className="flex items-center gap-2 rounded-[4px] bg-raised/50 px-2 py-1.5" title={w.path}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-ink">{w.title}</span>
                <span className="flex min-w-0 items-center gap-1 text-2xs text-ink-muted">
                  <GitBranch size={10} className="shrink-0" />
                  <span className="truncate font-mono">{w.branch ?? 'sem branch'}</span>
                  <span className="text-ink-faint">·</span>
                  <span className="truncate">{w.projectName}</span>
                </span>
              </span>
              {aside?.(w)}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Reason({ text }: { text: string }): ReactNode {
  return <span className="shrink-0 rounded-[3px] bg-wait/15 px-1.5 py-0.5 text-2xs font-medium text-wait">{text}</span>
}
