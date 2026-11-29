import { Play, Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import type { AttentionKind } from '@shared/attention'
import { BACKGROUND_PRESETS, clampBackground, presetUrl, userImageUrl } from '@shared/backgrounds'
import { clampCleanupDays } from '@shared/cleanup'
import { clampSettings } from '@shared/pomodoro'
import { DEFAULT_PREFERENCES, prefsEffects, withSidebarToggled } from '@shared/preferences'
import { dropSoundFile, shownChoice, soundOptions } from '@shared/sounds'
import { THEMES, type Theme, themeById } from '@shared/themes'
import { HTTPS_PORT, HTTP_PORT } from '@shared/remote'
import type { Preferences, RemoteStatus } from '@shared/types'
import { Button, IconButton } from '../../components/ui'
import { call, errorText, useEvent } from '../../lib/api'
import { applyBackground } from '../../lib/background'
import { playSound } from '../../lib/sound'
import { applyTheme } from '../../lib/theme'
import { useStore } from '../../store'
import { PageHeader } from '../config/ConfigPanel'
import { refreshSoundFiles } from '../notifications/useAttention'
import { setTerminalFontSize, setTerminalTheme } from '../terminal/registry'

/** Hide or show the left sidebar (header button, "Mostrar barra lateral" and ⌘B). */
export function toggleSidebar(): Promise<void> {
  return savePrefs(withSidebarToggled(useStore.getState().prefs))
}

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

          <NotificationsSection prefs={prefs} />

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

          <RemoteSection />

          <Section title="Limpeza">
            <NumberField
              label="Limpar conversas e worktrees paradas há mais de"
              unit="dias"
              value={prefs.cleanupDays}
              onCommit={(v) => void savePrefs({ ...prefs, cleanupDays: clampCleanupDays(v) })}
            />
            <Toggle
              checked={prefs.autoCleanup}
              onChange={(v) => void savePrefs({ ...prefs, autoCleanup: v })}
              label="Limpar automaticamente ao abrir o app"
            />
            <p className="text-2xs text-ink-faint">
              Usado pela lixeira do cabeçalho da worktree, que mostra o que sai antes de limpar, e pela limpeza ao abrir o app. Fixadas, abertas,
              aguardando você e worktrees com trabalho não salvo ficam.
            </p>
          </Section>
        </div>
      </div>
    </div>
  )
}

/** "Acesso remoto": main applies it (ports may be busy) and saves the outcome; the toggle shows what main reports. */
function RemoteSection(): ReactNode {
  const [status, setStatus] = useState<RemoteStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const reload = (): void => void call('remote:status').then(setStatus)
  useEffect(reload, [])
  useEvent('remote:changed', reload)
  const toggle = async (on: boolean): Promise<void> => {
    setBusy(true)
    try {
      const st = await call('remote:setEnabled', on)
      setStatus(st)
      const s = useStore.getState()
      s.setPrefs({ ...s.prefs, remoteAccess: st.enabled })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title="Acesso remoto">
      <Toggle checked={status?.enabled ?? false} onChange={(v) => !busy && void toggle(v)} label="Permitir iPhone e iPad pareados na rede" />
      {status?.error && <p className="text-xs text-err">{status.error}</p>}
      <p className="text-2xs text-ink-faint">
        Aparelhos pareados em Aparelhos (barra lateral) veem e controlam os chats pela rede local ou VPN, com HTTPS verificado pelo certificado do IAide. Portas {HTTPS_PORT} e{' '}
        {HTTP_PORT}.
      </p>
    </Section>
  )
}

function NotificationsSection({ prefs }: { prefs: Preferences }): ReactNode {
  const [test, setTest] = useState<'sent' | 'unsupported' | null>(null)
  const files = useStore((s) => s.soundFiles)
  const n = prefs.notifications
  const setN = (patch: Partial<Preferences['notifications']>): void => void savePrefs({ ...prefs, notifications: { ...n, ...patch } })
  const off = (on: boolean): string => (on ? 'flex flex-col gap-2.5 pl-6' : 'pointer-events-none flex flex-col gap-2.5 pl-6 opacity-40')

  function testInApp(): void {
    const at = Date.now()
    useStore.getState().pushAttention(
      { id: `test-${at}`, sessionId: '', cwd: '', kind: 'attention', title: 'IAide', body: 'Assim chegam os avisos dentro do app 🎉', at, read: false },
      { toast: true, center: false }
    )
    playSound(n.sounds.attention, 'attention', n.sounds.volume, files)
  }

  return (
    <Section title="Notificações">
      <Group title="Quando avisar">
        <Toggle checked={n.onAttention} onChange={(v) => setN({ onAttention: v })} label="Quando o Claude pedir permissão ou resposta" />
      </Group>

      <Group title="No sistema">
        <Toggle checked={n.enabled} onChange={(v) => setN({ enabled: v })} label="Notificações do sistema" />
        <div className={off(n.enabled)}>
          <Toggle checked={n.sound} onChange={(v) => setN({ sound: v })} label="Tocar som do sistema quando o Claude pedir atenção" />
          <Toggle checked={n.whenFocused} onChange={(v) => setN({ whenFocused: v })} label="Avisar mesmo com a janela do IAide em foco" />
        </div>
        {/* The Dock does not depend on the system notifications (routeAttention). */}
        <Toggle checked={n.dockBadge} onChange={(v) => setN({ dockBadge: v })} label="Mostrar número de pendências no Dock" />
        <Toggle checked={n.dockBounce} onChange={(v) => setN({ dockBounce: v })} label="Dock pula quando o Claude pedir atenção" />
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            onClick={() => {
              call('notifications:test').then((ok) => setTest(ok ? 'sent' : 'unsupported'))
            }}
          >
            Enviar notificação de teste
          </Button>
          {test === 'sent' && <span className="text-2xs text-ink-faint">Não apareceu? Libere o IAide em Ajustes do Sistema › Notificações.</span>}
          {test === 'unsupported' && <span className="text-2xs text-err">Este sistema não suporta notificações.</span>}
        </div>
      </Group>

      <Group title="No app">
        <Toggle checked={n.toasts} onChange={(v) => setN({ toasts: v })} label="Avisos flutuantes (toasts)" />
        <Toggle checked={n.center} onChange={(v) => setN({ center: v })} label="Central de notificações" />
        <div>
          <Button size="sm" onClick={testInApp}>
            Testar
          </Button>
        </div>
      </Group>

      <SoundsGroup prefs={prefs} files={files} />
    </Section>
  )
}

function SoundsGroup({ prefs, files }: { prefs: Preferences; files: string[] }): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const n = prefs.notifications
  const setSounds = (patch: Partial<Preferences['notifications']['sounds']>): void =>
    void savePrefs({ ...prefs, notifications: { ...n, sounds: { ...n.sounds, ...patch } } })
  const options = soundOptions(files)

  async function importSound(): Promise<void> {
    setError(null)
    setBusy(true)
    try {
      if (await call('sounds:import')) await refreshSoundFiles()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove(name: string): Promise<void> {
    setError(null)
    try {
      await call('sounds:remove', name)
      await refreshSoundFiles()
      const next = dropSoundFile(n.sounds, name)
      if (next.attention !== n.sounds.attention) setSounds(next)
    } catch (e) {
      setError(errorText(e))
    }
  }

  const row = (kind: AttentionKind, label: string): ReactNode => {
    const value = shownChoice(n.sounds[kind], kind, files)
    return (
      <div className="flex items-center gap-3 text-xs text-ink-muted">
        <span className="w-40">{label}</span>
        <select
          aria-label={label}
          value={value}
          onChange={(e) => setSounds({ [kind]: e.target.value })}
          className="h-6 w-48 rounded-[4px] border border-line bg-ground px-1.5 text-xs text-ink outline-none focus:border-focus"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <IconButton label="Ouvir som" disabled={value === 'none'} onClick={() => playSound(value, kind, n.sounds.volume, files)}>
          <Play size={12} />
        </IconButton>
      </div>
    )
  }

  return (
    <Group title="Sons">
      <Toggle checked={n.appSound} onChange={(v) => void savePrefs({ ...prefs, notifications: { ...n, appSound: v } })} label="Tocar sons do IAide" />
      <div className={n.appSound ? 'flex flex-col gap-2.5 pl-6' : 'pointer-events-none flex flex-col gap-2.5 pl-6 opacity-40'}>
        {row('attention', 'Quando aguardar interação')}
        <Slider label="Volume" unit="%" min={0} max={100} value={n.sounds.volume} onChange={(v) => setSounds({ volume: v })} />
        <div className="flex items-center gap-3">
          <Button size="sm" disabled={busy} onClick={() => void importSound()}>
            {busy ? 'Copiando…' : 'Importar som…'}
          </Button>
          <span className="text-2xs text-ink-faint">mp3, wav, ogg, m4a, aac ou aiff, até 5 MB</span>
        </div>
        {error && <p className="text-2xs text-err selectable">{error}</p>}
        {files.length > 0 && (
          <ul className="flex flex-col gap-1">
            {options
              .filter((o) => o.value.startsWith('file:'))
              .map((o) => (
                <li key={o.value} className="flex items-center gap-2 text-xs text-ink-muted">
                  <span className="w-40 truncate text-ink" title={o.value.slice('file:'.length)}>
                    {o.label}
                  </span>
                  <IconButton label={`Remover ${o.label}`} className="hover:text-err" onClick={() => void remove(o.value.slice('file:'.length))}>
                    <Trash2 size={12} />
                  </IconButton>
                </li>
              ))}
          </ul>
        )}
      </div>
    </Group>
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

/** Sub-heading inside a section. */
function Group({ title, children }: { title: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-2.5 [&+&]:mt-3">
      <h3 className="text-xs font-medium text-ink">{title}</h3>
      {children}
    </div>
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
