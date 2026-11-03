import { type ReactNode, useEffect, useState } from 'react'
import { clampSettings } from '@shared/pomodoro'
import { DEFAULT_PREFERENCES } from '@shared/preferences'
import { THEMES, type Theme, themeById } from '@shared/themes'
import type { Preferences } from '@shared/types'
import { Button } from '../../components/ui'
import { call } from '../../lib/api'
import { applyBackground } from '../../lib/background'
import { applyTheme } from '../../lib/theme'
import { useStore } from '../../store'
import { PageHeader } from '../config/ConfigPanel'
import { setTerminalFontSize, setTerminalTheme } from '../terminal/registry'

/** Apply preferences in this window right away and persist them to the profile. */
export async function savePrefs(next: Preferences): Promise<void> {
  const prev = useStore.getState().prefs
  useStore.getState().setPrefs(next)
  if (next.terminalFontSize !== prev.terminalFontSize) setTerminalFontSize(next.terminalFontSize)
  if (next.theme !== prev.theme || next.background !== prev.background) {
    applyTheme(themeById(next.theme))
    applyBackground(next.background, next.theme)
    setTerminalTheme(next.theme)
  }
  await call('preferences:set', next)
}

export function PreferencesView(): ReactNode {
  const prefs = useStore((s) => s.prefs)
  const [test, setTest] = useState<'sent' | 'unsupported' | null>(null)
  const n = prefs.notifications
  const setN = (patch: Partial<Preferences['notifications']>): void => void savePrefs({ ...prefs, notifications: { ...n, ...patch } })
  const pomo = prefs.pomodoro
  const setPomo = (patch: Partial<Preferences['pomodoro']>): void => void savePrefs({ ...prefs, pomodoro: clampSettings({ ...pomo, ...patch }) })

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Preferências" sub="Salvas no seu perfil do IAide e aplicadas na hora.">
        <Button variant="ghost" onClick={() => void savePrefs(DEFAULT_PREFERENCES)}>
          Restaurar padrão
        </Button>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <div className="flex max-w-3xl flex-col gap-7">
          <Section title="Tema">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(172px,1fr))] gap-3">
              {THEMES.map((t) => (
                <ThemeTile key={t.id} theme={t} active={prefs.theme === t.id} onSelect={() => void savePrefs({ ...prefs, theme: t.id })} />
              ))}
            </div>
          </Section>

          <Section title="Notificações">
            <Toggle checked={n.enabled} onChange={(v) => setN({ enabled: v })} label="Ativar notificações do sistema" />
            <div className={n.enabled ? 'flex flex-col gap-2.5 pl-6' : 'pointer-events-none flex flex-col gap-2.5 pl-6 opacity-40'}>
              <Toggle checked={n.onAttention} onChange={(v) => setN({ onAttention: v })} label="Quando o Claude pedir permissão ou resposta" />
              <Toggle checked={n.onStop} onChange={(v) => setN({ onStop: v })} label="Quando o Claude terminar o turno" />
              <Toggle checked={n.sound} onChange={(v) => setN({ sound: v })} label="Tocar som quando o Claude pedir atenção" />
              <Toggle
                checked={n.whenFocused}
                onChange={(v) => setN({ whenFocused: v })}
                label="Avisar mesmo com a janela do IAide em foco"
              />
            </div>
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                onClick={() => {
                  call('notifications:test').then((ok) => setTest(ok ? 'sent' : 'unsupported'))
                }}
              >
                Enviar notificação de teste
              </Button>
              {test === 'sent' && (
                <span className="text-2xs text-ink-faint">Não apareceu? Libere o IAide em Ajustes do Sistema › Notificações.</span>
              )}
              {test === 'unsupported' && <span className="text-2xs text-err">Este sistema não suporta notificações.</span>}
            </div>
          </Section>

          <Section title="Pomodoro">
            <Toggle checked={pomo.enabled} onChange={(v) => setPomo({ enabled: v })} label="Mostrar o Pomodoro na barra lateral" />
            <div className={pomo.enabled ? 'flex flex-col gap-2.5 pl-6' : 'pointer-events-none flex flex-col gap-2.5 pl-6 opacity-40'}>
              <div className="flex flex-wrap gap-x-6 gap-y-2.5">
                <NumberField label="Foco" unit="min" value={pomo.focusMin} onCommit={(v) => setPomo({ focusMin: v })} />
                <NumberField label="Pausa" unit="min" value={pomo.shortBreakMin} onCommit={(v) => setPomo({ shortBreakMin: v })} />
                <NumberField label="Pausa longa" unit="min" value={pomo.longBreakMin} onCommit={(v) => setPomo({ longBreakMin: v })} />
                <NumberField label="Focos até a pausa longa" value={pomo.cyclesBeforeLong} onCommit={(v) => setPomo({ cyclesBeforeLong: v })} />
              </div>
              <Toggle checked={pomo.sound} onChange={(v) => setPomo({ sound: v })} label="Tocar som no fim de cada fase" />
            </div>
          </Section>

          <Section title="Terminal">
            <label className="flex items-center gap-3 text-xs text-ink-muted">
              Tamanho da fonte
              <input
                type="range"
                min={10}
                max={20}
                step={0.5}
                value={prefs.terminalFontSize}
                onChange={(e) => void savePrefs({ ...prefs, terminalFontSize: Number(e.target.value) })}
                className="w-48 accent-[var(--color-focus)]"
              />
              <span className="num w-10 font-mono text-ink">{prefs.terminalFontSize}px</span>
            </label>
          </Section>

          <Section title="Nova demanda">
            <Toggle
              checked={prefs.openClaudeOnCreate}
              onChange={(v) => void savePrefs({ ...prefs, openClaudeOnCreate: v })}
              label="Abrir o Claude na worktree ao criar (padrão do checkbox)"
            />
          </Section>
        </div>
      </div>
    </div>
  )
}

/** A thumbnail of the IAide window painted in the theme's own colors: sidebar, a live strip, a terminal prompt. */
function ThemeTile({ theme: t, active, onSelect }: { theme: Theme; active: boolean; onSelect: () => void }): ReactNode {
  const { ui, ansi } = t
  const bar = (w: string, color: string, h = 3): ReactNode => <span className="block rounded-full" style={{ width: w, height: h, background: color }} />
  return (
    <button
      onClick={onSelect}
      aria-pressed={active}
      className={
        'group flex flex-col gap-1.5 rounded-[7px] p-1.5 text-left transition-colors ' +
        (active ? 'bg-raised ring-2 ring-focus' : 'hover:bg-raised/60')
      }
    >
      <span className="flex h-[84px] overflow-hidden rounded-[4px]" style={{ background: ui.ground, boxShadow: `inset 0 0 0 1px ${ui.line}` }}>
        <span className="flex w-[34%] flex-col gap-[5px] px-1.5 pt-2" style={{ background: ui.panel, borderRight: `1px solid ${ui.line}` }}>
          {bar('70%', ui.inkMuted)}
          <span className="mt-0.5 flex items-stretch gap-1 rounded-[2px] py-[3px] pr-1" style={{ background: ui.raised }}>
            <span className="w-[2px] rounded-full" style={{ background: ui.wait }} />
            <span className="flex flex-1 flex-col gap-[3px]">
              {bar('85%', ui.ink)}
              {bar('55%', ui.inkFaint, 2)}
            </span>
          </span>
          <span className="flex items-stretch gap-1 py-[3px] pr-1">
            <span className="w-[2px] rounded-full" style={{ background: ui.run }} />
            <span className="flex flex-1 flex-col gap-[3px]">
              {bar('65%', ui.inkMuted)}
              {bar('45%', ui.inkFaint, 2)}
            </span>
          </span>
        </span>
        <span className="flex flex-1 flex-col gap-[5px] px-2 pt-2.5 font-mono text-[9px] leading-none" style={{ background: ui.term }}>
          <span className="flex items-center gap-1">
            <span style={{ color: ansi[2] }}>❯</span>
            {bar('58%', ui.ink)}
          </span>
          <span className="flex gap-1 pl-3">
            {bar('22%', ansi[4])}
            {bar('30%', ansi[3])}
          </span>
          <span className="flex gap-1 pl-3">
            {bar('36%', ansi[5])}
            {bar('16%', ansi[1])}
          </span>
          <span className="flex items-center gap-1">
            <span style={{ color: ansi[2] }}>❯</span>
            <span className="block h-[9px] w-[5px]" style={{ background: t.cursor }} />
          </span>
        </span>
      </span>
      <span className="flex items-baseline justify-between px-0.5">
        <span className={active ? 'text-xs font-medium text-ink' : 'text-xs text-ink-muted group-hover:text-ink'}>{t.name}</span>
        <span className="text-2xs text-ink-faint">{t.kind === 'light' ? 'claro' : 'escuro'}</span>
      </span>
    </button>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactNode {
  return (
    <section>
      <h2 className="mb-3 text-2xs font-medium tracking-wide text-ink-faint uppercase">{title}</h2>
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }): ReactNode {
  return (
    <label className="flex items-center gap-2 text-xs text-ink-muted">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

/** Number input that saves on blur or Enter, so half-typed values are not persisted (and clamped) mid-edit. */
function NumberField({ label, unit, value, onCommit }: { label: string; unit?: string; value: number; onCommit: (v: number) => void }): ReactNode {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const commit = (): void => {
    const v = Number(draft)
    if (draft.trim() !== '' && Number.isFinite(v) && v !== value) onCommit(v)
    // A clamped commit may leave `value` unchanged; show the saved value either way.
    setDraft(String(value))
  }
  return (
    <label className="flex items-center gap-2 text-xs text-ink-muted">
      {label}
      <input
        type="number"
        inputMode="numeric"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="num h-6 w-14 rounded-[4px] border border-line bg-ground px-1.5 text-ink outline-none focus:border-focus"
      />
      {unit && <span className="text-ink-faint">{unit}</span>}
    </label>
  )
}
