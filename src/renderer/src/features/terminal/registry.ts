// xterm instances live outside React so switching worktrees never loses scrollback.
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { backgroundStyle } from '@shared/backgrounds'
import { terminalTheme, themeById } from '@shared/themes'
import { api, call } from '../../lib/api'
import { useStore } from '../../store'
import { handleOptionKey } from './optionKey'

interface Entry {
  term: Terminal
  fit: FitAddon
  el: HTMLDivElement
  opened: boolean
}

const entries = new Map<string, Entry>()

/** xterm theme for the current preferences; over a background image xterm paints nothing and the term surface shows through. */
function currentTheme(themeId = useStore.getState().prefs.theme): Record<string, string> {
  const theme = themeById(themeId)
  return { ...terminalTheme(theme), background: backgroundStyle(useStore.getState().prefs.background, theme).terminalBackground }
}


export function getTerm(ptyId: string): Entry {
  let e = entries.get(ptyId)
  if (e) return e
  const term = new Terminal({
    // Nerd-font fallbacks render prompt glyphs (starship, p10k) when the user has one installed.
    fontFamily: "'IBM Plex Mono', 'Symbols Nerd Font Mono', 'MesloLGS NF', 'JetBrainsMono Nerd Font', 'Hack Nerd Font', ui-monospace, monospace",
    fontSize: useStore.getState().prefs.terminalFontSize,
    lineHeight: 1.2,
    cursorBlink: true,
    allowProposedApi: true,
    scrollback: 20000,
    macOptionIsMeta: true,
    allowTransparency: true,
    theme: currentTheme(),
    // Hyperlinks (OSC 8) from claude; xterm's default asks confirm() and opens an empty window the app denies.
    linkHandler: { activate: (_ev, uri) => call('shell:openUrl', uri) }
  })
  const fit = new FitAddon()
  term.loadAddon(fit)
  term.loadAddon(new WebLinksAddon((_ev, uri) => call('shell:openUrl', uri)))
  term.onData((d) => call('pty:write', ptyId, d))
  term.onResize(({ cols, rows }) => call('pty:resize', ptyId, cols, rows))
  term.attachCustomKeyEventHandler((ev) => {
    // Cmd+C copies a selection instead of sending SIGINT; Shift+Enter inserts a newline in claude.
    if (ev.type === 'keydown' && ev.metaKey && ev.key === 'c' && term.hasSelection()) {
      void navigator.clipboard.writeText(term.getSelection())
      return false
    }
    if (ev.type === 'keydown' && ev.key === 'Enter' && ev.shiftKey) {
      call('pty:write', ptyId, '\x1b\r')
      return false
    }
    return handleOptionKey(ev, (d) => call('pty:write', ptyId, d))
  })
  const el = document.createElement('div')
  el.style.height = '100%'
  el.style.width = '100%'
  e = { term, fit, el, opened: false }
  entries.set(ptyId, e)
  return e
}

/** Recolor every open terminal. */
export function setTerminalTheme(themeId: string): void {
  const theme = currentTheme(themeId)
  for (const e of entries.values()) e.term.options.theme = theme
}

/** Apply a new font size to every open terminal and refit the visible ones. */
export function setTerminalFontSize(size: number): void {
  for (const e of entries.values()) {
    e.term.options.fontSize = size
    if (e.opened && e.el.clientWidth > 0 && e.el.clientHeight > 0) {
      try {
        e.fit.fit()
      } catch {
        // detached mid-resize; the next attach refits
      }
    }
  }
}

export function attachTerm(ptyId: string, container: HTMLElement): () => void {
  const e = getTerm(ptyId)
  container.appendChild(e.el)
  if (!e.opened) {
    e.term.open(e.el)
    e.opened = true
  }
  const refit = (): void => {
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      try {
        e.fit.fit()
      } catch {
        /* not measurable yet */
      }
    }
  }
  const ro = new ResizeObserver(() => requestAnimationFrame(refit))
  ro.observe(container)
  requestAnimationFrame(() => {
    refit()
    e.term.focus()
  })
  return () => {
    ro.disconnect()
    if (e.el.parentElement === container) container.removeChild(e.el)
  }
}

export function disposeTerm(ptyId: string): void {
  entries.get(ptyId)?.term.dispose()
  entries.delete(ptyId)
}

/** Drop scrollback (ED3) but keep the viewport, which claude's renderer still tracks. */
export function clearScrollback(ptyId: string): void {
  entries.get(ptyId)?.term.write('\x1b[3J')
}

export function focusTerm(ptyId: string): void {
  entries.get(ptyId)?.term.focus()
}

/** Output main held while no window listened (a task run with the window closed), written before live output. */
export function writeHeld(held: Record<string, string>): void {
  for (const [ptyId, data] of Object.entries(held)) getTerm(ptyId).term.write(data)
}

/** Wire PTY output to terminals once per app. */
export function startPtyStream(onExit: (ptyId: string, code: number) => void): () => void {
  const offData = api.on('pty:data', ({ ptyId, data }) => getTerm(ptyId).term.write(data))
  const offExit = api.on('pty:exit', ({ ptyId, exitCode }) => {
    getTerm(ptyId).term.write(`\r\n\x1b[2m[processo encerrado: ${exitCode}]\x1b[0m\r\n`)
    onExit(ptyId, exitCode)
  })
  return () => {
    offData()
    offExit()
  }
}
