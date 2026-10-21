// xterm instances live outside React so switching worktrees never loses scrollback.
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { api, call } from '../../lib/api'

interface Entry {
  term: Terminal
  fit: FitAddon
  el: HTMLDivElement
  opened: boolean
}

const entries = new Map<string, Entry>()

const THEME = {
  background: '#11161c',
  foreground: '#d7dee6',
  cursor: '#f2b84b',
  cursorAccent: '#11161c',
  selectionBackground: '#3a4a5c',
  black: '#1a222b',
  red: '#f07167',
  green: '#7fc99a',
  yellow: '#f2b84b',
  blue: '#7d9cf0',
  magenta: '#c49cde',
  cyan: '#5cc8d6',
  white: '#d7dee6',
  brightBlack: '#5d6b7b',
  brightRed: '#ff8d84',
  brightGreen: '#9fe0b6',
  brightYellow: '#ffd07a',
  brightBlue: '#a3b8ff',
  brightMagenta: '#dcb8f0',
  brightCyan: '#8de0ea',
  brightWhite: '#ffffff'
}

export function getTerm(ptyId: string): Entry {
  let e = entries.get(ptyId)
  if (e) return e
  const term = new Terminal({
    // Nerd-font fallbacks render prompt glyphs (starship, p10k) when the user has one installed.
    fontFamily: "'IBM Plex Mono', 'Symbols Nerd Font Mono', 'MesloLGS NF', 'JetBrainsMono Nerd Font', 'Hack Nerd Font', ui-monospace, monospace",
    fontSize: 12.5,
    lineHeight: 1.2,
    cursorBlink: true,
    allowProposedApi: true,
    scrollback: 20000,
    macOptionIsMeta: true,
    theme: THEME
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
    return true
  })
  const el = document.createElement('div')
  el.style.height = '100%'
  el.style.width = '100%'
  e = { term, fit, el, opened: false }
  entries.set(ptyId, e)
  return e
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

export function focusTerm(ptyId: string): void {
  entries.get(ptyId)?.term.focus()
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
