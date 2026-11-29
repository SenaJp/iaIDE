import { DEFAULT_BACKGROUND, clampBackground } from './backgrounds'
import { DEFAULT_CLEANUP_DAYS, clampCleanupDays } from './cleanup'
import { DEFAULT_MUSIC, clampMusic } from './music'
import { DEFAULT_POMODORO, clampSettings } from './pomodoro'
import { DEFAULT_SKILL_REPOS, clampSkillRepos } from './skillsMarket'
import { DEFAULT_SOUNDS, clampSounds } from './sounds'
import { DEFAULT_THEME } from './themes'
import type { Preferences, SidebarSection } from './types'

const SIDEBAR_SECTIONS: SidebarSection[] = ['tasks', 'projects']

export const DEFAULT_PREFERENCES: Preferences = {
  notifications: {
    enabled: true,
    onAttention: true,
    sound: true,
    whenFocused: false,
    dockBadge: true,
    dockBounce: true,
    toasts: true,
    center: true,
    appSound: true,
    sounds: DEFAULT_SOUNDS
  },
  theme: DEFAULT_THEME,
  terminalFontSize: 12.5,
  openClaudeOnCreate: true,
  showInspector: true,
  showSidebar: true,
  sidebarRunningOnly: false,
  collapsedProjects: [],
  collapsedChats: [],
  collapsedSections: [],
  pomodoro: DEFAULT_POMODORO,
  background: DEFAULT_BACKGROUND,
  music: DEFAULT_MUSIC,
  skillRepos: DEFAULT_SKILL_REPOS,
  cleanupDays: DEFAULT_CLEANUP_DAYS,
  autoCleanup: true,
  remoteAccess: false
}

/** What a preferences change must redo in the window; `repaint` = theme tokens, background and terminal colors. */
export function prefsEffects(prev: Preferences, next: Preferences): { repaint: boolean; fontSize: boolean } {
  return { repaint: next.theme !== prev.theme || next.background !== prev.background, fontSize: next.terminalFontSize !== prev.terminalFontSize }
}

/** What `preferences:set` stores: the window's copy, except remote access, which only `remote:setEnabled` changes (a stale window must not reopen the ports). */
export function prefsToStore(incoming: Preferences, stored: Preferences): Preferences {
  return { ...incoming, remoteAccess: stored.remoteAccess }
}

/** The same preferences with the left sidebar flipped. */
export function withSidebarToggled(p: Preferences): Preferences {
  return { ...p, showSidebar: !p.showSidebar }
}

/** Preferences after a click on the sidebar's eye button: the running-only filter flipped, the rest kept. */
export function toggleRunningOnly(prefs: Preferences): Preferences {
  return { ...prefs, sidebarRunningOnly: !prefs.sidebarRunningOnly }
}

/** A stored list of ids or paths; anything but an array of strings gives none. */
function stringList(v: unknown): string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : []
}

/** Fill gaps in a stored (possibly older) preferences object with the current defaults. */
export function withDefaults(stored: Partial<Preferences> | null): Preferences {
  // `onStop` (notify a finished turn) was dropped; older profiles still carry it.
  const { onStop: _onStop, ...notifications } = (stored?.notifications ?? {}) as Partial<Preferences['notifications']> & { onStop?: unknown }
  return {
    ...DEFAULT_PREFERENCES,
    ...stored,
    notifications: { ...DEFAULT_PREFERENCES.notifications, ...notifications, sounds: clampSounds(stored?.notifications?.sounds) },
    pomodoro: clampSettings(stored?.pomodoro),
    background: clampBackground(stored?.background),
    music: clampMusic(stored?.music),
    skillRepos: clampSkillRepos(stored?.skillRepos),
    cleanupDays: clampCleanupDays(stored?.cleanupDays),
    autoCleanup: typeof stored?.autoCleanup === 'boolean' ? stored.autoCleanup : true,
    remoteAccess: stored?.remoteAccess === true,
    collapsedProjects: stringList(stored?.collapsedProjects),
    collapsedChats: stringList(stored?.collapsedChats),
    collapsedSections: stringList(stored?.collapsedSections).filter((s): s is SidebarSection => SIDEBAR_SECTIONS.includes(s as SidebarSection))
  }
}
