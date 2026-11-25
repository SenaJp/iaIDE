// With macOptionIsMeta every Option combo becomes ESC+key, so Option+C ("ç" on US-based Mac layouts) would send ESC c.
const PASS_THROUGH = new Set(['ç', 'Ç'])

/** The character to type for an Option keydown that should not act as Meta, or null to let xterm handle it. */
export function optionChar(ev: { type: string; key: string; altKey: boolean; metaKey: boolean; ctrlKey: boolean }): string | null {
  if (ev.type !== 'keydown' || !ev.altKey || ev.metaKey || ev.ctrlKey) return null
  return PASS_THROUGH.has(ev.key) ? ev.key : null
}

/** xterm custom key handler step: types the character itself and returns false (xterm stops), or true to let xterm handle the key. */
export function handleOptionKey(ev: Parameters<typeof optionChar>[0], write: (data: string) => void): boolean {
  const typed = optionChar(ev)
  if (!typed) return true
  write(typed)
  return false
}
