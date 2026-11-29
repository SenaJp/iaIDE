// Which sidebar sections are minimized, kept in `Preferences` so they survive a restart. Pure rules (the renderer has no DOM tests).
import type { Preferences, SidebarSection } from './types'

/** A sidebar section shows its list unless it was minimized; its header always shows. */
export function sectionOpen(prefs: Preferences, section: SidebarSection): boolean {
  return !prefs.collapsedSections.includes(section)
}

/** A click on a section title: that section flips, everything else kept. */
export function withSectionToggled(prefs: Preferences, section: SidebarSection): Preferences {
  const rest = prefs.collapsedSections.filter((s) => s !== section)
  return { ...prefs, collapsedSections: sectionOpen(prefs, section) ? [...rest, section] : rest }
}
