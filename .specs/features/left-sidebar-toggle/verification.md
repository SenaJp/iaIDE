# Left Sidebar Toggle verification

**Verdict**: FAIL
**Mutations**: 3 - probed C5, C2, C4
**Proofs**: `proofs.md` at 0758ea2 (mutation run by `check_proofs.py --mutations` at ef0d99d, same product code)
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| The display rule for a hidden sidebar (no sidebar panel, "Mostrar barra lateral" shown, headers inset through `data-sidebar`) lives only in `App.tsx` JSX. Removing the show button strands the user with no way back except ⌘B, and no test fails (AC 2, AC 3; lesson L-001) | mutation `C2/C3 with the sidebar hidden, "Mostrar barra lateral" never renders` (`src/renderer/src/App.tsx:104` `{!showSidebar && (` -> `{false && (`) not killed by the full suite `npx vitest run` (335 pass) | move the rule into a pure shared function, e.g. `sidebarLayout(showSidebar)` in `src/shared/shortcuts.ts` or a new `src/shared/sidebar.ts`, returning `{ sidebar, showButton, inset }`. Have `App.tsx` render from it, and add a check asserting `sidebarLayout(false)` is `{ sidebar: false, showButton: true, inset: 'hidden' }` and `sidebarLayout(true)` is the reverse | 2e09f64 |
| C4 says ⌘B "toggles the sidebar", but its proof only checks that the key is recognised. The flip itself (`toggleSidebar` in `PreferencesView.tsx`) has no test: a toggle that only ever hides passes every proof (AC 3, AC 4) | mutation `C3/C4 toggleSidebar only hides` (`src/renderer/src/features/settings/PreferencesView.tsx:23` `showSidebar: !prefs.showSidebar` -> `showSidebar: false`) not killed by `tests/shortcuts.test.ts -t "cmd b toggles the sidebar"`. No file under `tests/` references `toggleSidebar` | put the flip in a pure `withSidebarToggled(prefs): Preferences` in `src/shared/preferences.ts` and have `toggleSidebar` call `savePrefs(withSidebarToggled(prefs))`. Then assert true -> false -> true and that the other fields (e.g. `showInspector`, `theme`) are unchanged, under C4's test name or a new check | abb6d10 |

Mutation `C5 Option+⌘B toggles the sidebar` (`src/shared/shortcuts.ts:13`, Alt guard dropped) was killed by `"other combinations do not toggle"`.

Probed without finding (throwaway test at HEAD, deleted): Ctrl+B with Caps Lock (`key: 'B'`) on linux toggles; Ctrl+Shift+B and Ctrl+Alt+B on linux do not; `freebsd` falls into the Ctrl branch; Option+⌘B with `key: '∫'` and ⌘+Backspace do not toggle; `withDefaults(null)` and `withDefaults({})` give `showSidebar: true`, and `{ showSidebar: false }` is kept. `.header-inset` 112px clears the 24px button at `left-[78px]` (ends at 102px). Every `<header>` at the top of `main` (PageHeader, WorktreeHeader) carries `.header-inset`.

Notes, not owed by this spec: holding ⌘B auto-repeats the toggle because `e.repeat` is not checked. A ⌘B pressed before `preferences:get` resolves saves `DEFAULT_PREFERENCES` with the sidebar flipped, which overwrites the stored profile. Every `savePrefs` caller shares this risk, but the global shortcut is the first caller that is live from the first frame.
