// Pre-selectable color themes. Each maps the app's design tokens (styles.css `--color-*`) plus the
// terminal's 16 ANSI colors; typography and layout never change between themes.

export type UiToken =
  | 'ground'
  | 'panel'
  | 'raised'
  | 'line'
  | 'lineSoft'
  | 'ink'
  | 'inkMuted'
  | 'inkFaint'
  | 'wait'
  | 'run'
  | 'err'
  | 'ok'
  | 'focus'
  | 'tokRead'
  | 'tokWrite'
  | 'tokInput'
  | 'tokOutput'
  | 'term'

export interface Theme {
  id: string
  name: string
  kind: 'dark' | 'light'
  ui: Record<UiToken, string>
  /** black red green yellow blue magenta cyan white, then the bright variants in the same order. */
  ansi: string[]
  cursor: string
  selection: string
}

export const THEMES: Theme[] = [
  {
    id: 'iaide',
    name: 'IAide Noite',
    kind: 'dark',
    ui: {
      ground: '#141a21',
      panel: '#1a222b',
      raised: '#222c37',
      line: '#2c3845',
      lineSoft: '#232d38',
      ink: '#d7dee6',
      inkMuted: '#8593a3',
      inkFaint: '#5d6b7b',
      wait: '#f2b84b',
      run: '#5cc8d6',
      err: '#f07167',
      ok: '#7fc99a',
      focus: '#8ea2ff',
      tokRead: '#3987e5',
      tokWrite: '#199e70',
      tokInput: '#9085e9',
      tokOutput: '#c98500',
      term: '#11161c'
    },
    ansi: [
      '#1a222b', '#f07167', '#7fc99a', '#f2b84b', '#7d9cf0', '#c49cde', '#5cc8d6', '#d7dee6',
      '#5d6b7b', '#ff8d84', '#9fe0b6', '#ffd07a', '#a3b8ff', '#dcb8f0', '#8de0ea', '#f4f7fa'
    ],
    cursor: '#f2b84b',
    selection: '#3a4a5c'
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    kind: 'dark',
    ui: {
      ground: '#282828',
      panel: '#32302f',
      raised: '#3c3836',
      line: '#504945',
      lineSoft: '#3c3836',
      ink: '#ebdbb2',
      inkMuted: '#a89984',
      inkFaint: '#7c6f64',
      wait: '#fabd2f',
      run: '#8ec07c',
      err: '#fb4934',
      ok: '#b8bb26',
      focus: '#83a598',
      tokRead: '#83a598',
      tokWrite: '#8ec07c',
      tokInput: '#d3869b',
      tokOutput: '#fe8019',
      term: '#1d2021'
    },
    ansi: [
      '#282828', '#cc241d', '#98971a', '#d79921', '#458588', '#b16286', '#689d6a', '#a89984',
      '#928374', '#fb4934', '#b8bb26', '#fabd2f', '#83a598', '#d3869b', '#8ec07c', '#ebdbb2'
    ],
    cursor: '#fe8019',
    selection: '#504945'
  },
  {
    id: 'gruvbox-light',
    name: 'Gruvbox Light',
    kind: 'light',
    ui: {
      ground: '#fbf1c7',
      panel: '#f2e5bc',
      raised: '#ebdbb2',
      line: '#d5c4a1',
      lineSoft: '#e6d6ac',
      ink: '#3c3836',
      inkMuted: '#665c54',
      inkFaint: '#928374',
      wait: '#b57614',
      run: '#427b58',
      err: '#9d0006',
      ok: '#79740e',
      focus: '#076678',
      tokRead: '#076678',
      tokWrite: '#427b58',
      tokInput: '#8f3f71',
      tokOutput: '#af3a03',
      term: '#f9f5d7'
    },
    ansi: [
      '#fbf1c7', '#cc241d', '#98971a', '#d79921', '#458588', '#b16286', '#689d6a', '#7c6f64',
      '#928374', '#9d0006', '#79740e', '#b57614', '#076678', '#8f3f71', '#427b58', '#3c3836'
    ],
    cursor: '#af3a03',
    selection: '#d5c4a1'
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    kind: 'dark',
    ui: {
      ground: '#1e1e2e',
      panel: '#181825',
      raised: '#313244',
      line: '#45475a',
      lineSoft: '#2a2b3c',
      ink: '#cdd6f4',
      inkMuted: '#a6adc8',
      inkFaint: '#7f849c',
      wait: '#f9e2af',
      run: '#94e2d5',
      err: '#f38ba8',
      ok: '#a6e3a1',
      focus: '#b4befe',
      tokRead: '#89b4fa',
      tokWrite: '#94e2d5',
      tokInput: '#cba6f7',
      tokOutput: '#fab387',
      term: '#11111b'
    },
    ansi: [
      '#45475a', '#f38ba8', '#a6e3a1', '#f9e2af', '#89b4fa', '#f5c2e7', '#94e2d5', '#bac2de',
      '#585b70', '#f38ba8', '#a6e3a1', '#f9e2af', '#89b4fa', '#f5c2e7', '#94e2d5', '#a6adc8'
    ],
    cursor: '#f5e0dc',
    selection: '#45475a'
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    kind: 'dark',
    ui: {
      ground: '#1a1b26',
      panel: '#16161e',
      raised: '#292e42',
      line: '#3b4261',
      lineSoft: '#232433',
      ink: '#c0caf5',
      inkMuted: '#a9b1d6',
      inkFaint: '#737aa2',
      wait: '#e0af68',
      run: '#7dcfff',
      err: '#f7768e',
      ok: '#9ece6a',
      focus: '#7aa2f7',
      tokRead: '#7aa2f7',
      tokWrite: '#73daca',
      tokInput: '#bb9af7',
      tokOutput: '#ff9e64',
      term: '#16161e'
    },
    ansi: [
      '#15161e', '#f7768e', '#9ece6a', '#e0af68', '#7aa2f7', '#bb9af7', '#7dcfff', '#a9b1d6',
      '#414868', '#f7768e', '#9ece6a', '#e0af68', '#7aa2f7', '#bb9af7', '#7dcfff', '#c0caf5'
    ],
    cursor: '#c0caf5',
    selection: '#283457'
  },
  {
    id: 'nord',
    name: 'Nord',
    kind: 'dark',
    ui: {
      ground: '#2e3440',
      panel: '#292e39',
      raised: '#3b4252',
      line: '#434c5e',
      lineSoft: '#353b48',
      ink: '#e5e9f0',
      inkMuted: '#b7bfcc',
      inkFaint: '#7b88a1',
      wait: '#ebcb8b',
      run: '#88c0d0',
      err: '#bf616a',
      ok: '#a3be8c',
      focus: '#81a1c1',
      tokRead: '#5e81ac',
      tokWrite: '#8fbcbb',
      tokInput: '#b48ead',
      tokOutput: '#d08770',
      term: '#272c36'
    },
    ansi: [
      '#3b4252', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#88c0d0', '#e5e9f0',
      '#4c566a', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#8fbcbb', '#eceff4'
    ],
    cursor: '#d8dee9',
    selection: '#434c5e'
  },
  {
    id: 'dracula',
    name: 'Dracula',
    kind: 'dark',
    ui: {
      ground: '#282a36',
      panel: '#21222c',
      raised: '#343746',
      line: '#44475a',
      lineSoft: '#2f3140',
      ink: '#f8f8f2',
      inkMuted: '#b6b9cc',
      inkFaint: '#6272a4',
      wait: '#f1fa8c',
      run: '#8be9fd',
      err: '#ff5555',
      ok: '#50fa7b',
      focus: '#bd93f9',
      tokRead: '#8be9fd',
      tokWrite: '#50fa7b',
      tokInput: '#bd93f9',
      tokOutput: '#ffb86c',
      term: '#1e1f29'
    },
    ansi: [
      '#21222c', '#ff5555', '#50fa7b', '#f1fa8c', '#bd93f9', '#ff79c6', '#8be9fd', '#f8f8f2',
      '#6272a4', '#ff6e6e', '#69ff94', '#ffffa5', '#d6acff', '#ff92df', '#a4ffff', '#fbfbf7'
    ],
    cursor: '#f8f8f2',
    selection: '#44475a'
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    kind: 'light',
    ui: {
      ground: '#fdf6e3',
      panel: '#f4eedb',
      raised: '#eee8d5',
      line: '#ddd6c1',
      lineSoft: '#e9e2cd',
      ink: '#073642',
      inkMuted: '#586e75',
      inkFaint: '#93a1a1',
      wait: '#b58900',
      run: '#2aa198',
      err: '#dc322f',
      ok: '#859900',
      focus: '#268bd2',
      tokRead: '#268bd2',
      tokWrite: '#2aa198',
      tokInput: '#6c71c4',
      tokOutput: '#cb4b16',
      term: '#f7f0dc'
    },
    ansi: [
      '#073642', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#eee8d5',
      '#002b36', '#cb4b16', '#586e75', '#657b83', '#839496', '#6c71c4', '#93a1a1', '#fdf6e3'
    ],
    cursor: '#586e75',
    selection: '#e4dcc4'
  }
]

export const DEFAULT_THEME = 'iaide'

export function themeById(id: string | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}

/** xterm.js ITheme for a theme. */
export function terminalTheme(t: Theme): Record<string, string> {
  const names = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
  const out: Record<string, string> = {
    background: t.ui.term,
    foreground: t.ui.ink,
    cursor: t.cursor,
    cursorAccent: t.ui.term,
    selectionBackground: t.selection
  }
  names.forEach((n, i) => {
    out[n] = t.ansi[i]
    out[`bright${n[0].toUpperCase()}${n.slice(1)}`] = t.ansi[i + 8]
  })
  return out
}
