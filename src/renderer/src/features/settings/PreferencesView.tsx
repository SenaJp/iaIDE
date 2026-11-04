import { type ReactNode, useEffect, useState } from 'react'
import { BACKGROUND_PRESETS, clampBackground, presetUrl, userImageUrl } from '@shared/backgrounds'
import { clampSettings } from '@shared/pomodoro'
import { DEFAULT_PREFERENCES, prefsEffects } from '@shared/preferences'
import { THEMES, type Theme, themeById } from '@shared/themes'
import type { Preferences } from '@shared/types'
import { Button } from '../../components/ui'
import { call, errorText } from '../../lib/api'
import { applyBackground } from '../../lib/background'
import { applyTheme } from '../../lib/theme'
import { useStore } from '../../store'
import { PageHeader } from '../config/ConfigPanel'
import { setTerminalFontSize, setTerminalTheme } from '../terminal/registry'

/** Apply preferences in this window right away and persist them to the profile. */
export async function savePrefs(next: Preferences): Promise<void> {
  const prev = useStore.getState().prefs
  useStore.getState().setPrefs(next)
  const fx = prefsEffects(prev, next)
  if (fx.fontSize) setTerminalFontSize(next.terminalFontSize)
  if (fx.repaint) {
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

          <BackgroundSection prefs={prefs} />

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

          <Section title="Música">
            <Toggle
              checked={prefs.music.enabled}
              onChange={(v) => void savePrefs({ ...prefs, music: { ...prefs.music, enabled: v } })}
              label="Mostrar o player na barra lateral"
            />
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

function BackgroundSection({ prefs }: { prefs: Preferences }): ReactNode {
  const bg = prefs.background
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState<'file' | 'link' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const setBg = (patch: Partial<Preferences['background']>): void => void savePrefs({ ...prefs, background: clampBackground({ ...bg, ...patch }) })

  async function own(kind: 'file' | 'link'): Promise<void> {
    setError(null)
    setBusy(kind)
    try {
      const name = kind === 'file' ? await call('background:pickFile') : await call('background:fromUrl', link)
      if (name) {
        setBg({ kind: 'user', userFile: name })
        if (kind === 'link') setLink('')
      }
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const off = bg.kind === 'none'
  return (
    <Section title="Fundo">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3">
        <BgTile label="Nenhum" active={off} onSelect={() => setBg({ kind: 'none' })} />
        {bg.userFile && (
          <BgTile label="Sua imagem" image={userImageUrl(bg.userFile)} active={bg.kind === 'user'} onSelect={() => setBg({ kind: 'user' })} />
        )}
        {BACKGROUND_PRESETS.map((p) => (
          <BgTile
            key={p.id}
            label={p.title}
            image={presetUrl(p.id, true)}
            credit={{ text: p.credit, url: p.source }}
            active={bg.kind === 'preset' && bg.preset === p.id}
            onSelect={() => setBg({ kind: 'preset', preset: p.id })}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy !== null} onClick={() => void own('file')}>
          {busy === 'file' ? 'Copiando…' : 'Escolher arquivo…'}
        </Button>
        <form
          className="flex min-w-[280px] flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (link.trim()) void own('link')
          }}
        >
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://… link de uma imagem"
            aria-label="Link da imagem de fundo"
            className="h-6 min-w-0 flex-1 rounded-[4px] border border-line bg-ground px-2 text-xs text-ink outline-none select-text focus:border-focus"
          />
          <Button size="sm" type="submit" disabled={busy !== null || !link.trim()}>
            {busy === 'link' ? 'Baixando…' : 'Usar link'}
          </Button>
        </form>
        {!off && (
          <Button size="sm" variant="ghost" onClick={() => setBg({ kind: 'none' })}>
            Remover fundo
          </Button>
        )}
      </div>
      {error && <p className="text-2xs text-err selectable">{error}</p>}
      <div className={off ? 'pointer-events-none flex flex-col gap-2 opacity-40' : 'flex flex-col gap-2'}>
        <Slider label="Escurecer" unit="%" min={0} max={80} value={bg.dim} onChange={(v) => setBg({ dim: v })} />
        <Slider label="Desfoque" unit="px" min={0} max={20} value={bg.blur} onChange={(v) => setBg({ blur: v })} />
        <Slider label="Opacidade dos painéis" unit="%" min={40} max={100} value={bg.panelOpacity} onChange={(v) => setBg({ panelOpacity: v })} />
      </div>
    </Section>
  )
}

function BgTile({
  label,
  image,
  credit,
  active,
  onSelect
}: {
  label: string
  image?: string
  credit?: { text: string; url: string }
  active: boolean
  onSelect: () => void
}): ReactNode {
  return (
    <div className={'flex flex-col gap-1 rounded-[7px] p-1.5 ' + (active ? 'bg-raised ring-2 ring-focus' : 'hover:bg-raised/60')}>
      <button onClick={onSelect} aria-pressed={active} aria-label={`Fundo: ${label}`} className="block overflow-hidden rounded-[4px]">
        {image ? (
          <img src={image} alt="" draggable={false} className="block h-[72px] w-full object-cover" />
        ) : (
          <span className="flex h-[72px] items-center justify-center bg-ground text-2xs text-ink-faint shadow-[inset_0_0_0_1px_var(--color-line)]">
            cor do tema
          </span>
        )}
      </button>
      <span className="flex items-baseline justify-between gap-1 px-0.5">
        <span className={'truncate text-xs ' + (active ? 'font-medium text-ink' : 'text-ink-muted')}>{label}</span>
        {credit && (
          <button className="shrink-0 text-2xs text-ink-faint hover:text-ink hover:underline" onClick={() => call('shell:openUrl', credit.url)}>
            {credit.text}
          </button>
        )}
      </span>
    </div>
  )
}

function Slider({ label, unit, min, max, value, onChange }: { label: string; unit: string; min: number; max: number; value: number; onChange: (v: number) => void }): ReactNode {
  return (
    <label className="flex items-center gap-3 text-xs text-ink-muted">
      <span className="w-40">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-48 accent-[var(--color-focus)]"
      />
      <span className="num w-12 font-mono text-ink">
        {value}
        {unit}
      </span>
    </label>
  )
}
