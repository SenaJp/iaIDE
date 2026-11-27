# Sidebar Collapse verification

**Verdict**: FAIL
**Mutations**: 3 - probed C8, C5/C6, C1
**Proofs**: `proofs.md` at f504cee (HEAD 631441d adds only proofs.md)
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| COL-07 AC3 says a stored list that "não é uma lista de textos" means everything expanded; the code keeps the string entries of a mixed list, and C7 plus its test assert that departure, not the criterion | own example at HEAD: `withDefaults({ collapsedProjects: ['p1', 3] })` leaves `p1` collapsed (`projectOpen` false); `src/shared/preferences.ts:55` filters; `tests/sidebar-collapse.test.ts:28-32` expects `['p1','p2']` | either `stringList` returns `[]` unless every entry is a string (and the test asserts that), or append a new criterion with a new ID that approves "keep the string entries" and point C7 at it. Do not edit the approved AC || 2416910 |
| C8 "without Shift it does not match" is only tested on macOS. Off macOS, plain Ctrl+E (readline end-of-line in the terminal) can match, get `preventDefault`, and be taken from the terminal with every test green | mutation `C8 Shift no longer required off macOS` at `src/shared/shortcuts.ts:21` not killed; `tests/sidebar-collapse.test.ts:168` is the only no-Shift case, and it is `darwin` | assert `isCollapseAllKey(key({ ctrlKey: true, shiftKey: false }), 'linux')` and `'win32'` are false (also Ctrl+Meta+Shift+E on linux, which is untested too) || c44d3fc |
| Edge case 2 / C5 "applies to every registered project and worktree, hidden by the eye filter or not": the test cannot fail on that. `withAllToggled` never sees the filter. The choice of what gets toggled lives in the renderer with no test (L-001) | mutation `C5/C6 collapse-all skips worktrees the eye filter hides` at `src/renderer/src/features/sidebar/Sidebar.tsx:42` not killed; `tests/sidebar-collapse.test.ts:121-127` only names ids `'shown'`/`'hidden'` | move the selection of targets (all `projects` ids plus `worktreePaths(worktrees)`, with no filter) into a pure shared function that takes the store's projects, worktrees and filter state, and test it with `sidebarRunningOnly: true` and a worktree the filter hides || 8996626 |
| C1 "clicking another worktree shows its chats and leaves the open one as it was" depends on how the renderer works out `viewing`, and that has no test (L-001). If every click counts as a click on the open worktree, clicking a second worktree collapses its chats and all tests stay green | mutation `C1 every worktree click counts as a click on the open one` at `src/renderer/src/features/sidebar/Sidebar.tsx:407` not killed | have the shared rule take the `View` (or add a pure `viewingPath(view)` used by both `select()` and the `active`/hint selector) and test overview, another worktree and the same worktree || 50b4320 |

Probed and holding (no finding): with 500 projects and 2000 worktrees, collapse-all, opening one project by hand and collapse-all again give labels Expandir, Recolher, Expandir, and chats stay hidden; a stored duplicate `['/a','/a']` clicked on the open `/a` shows its chats; xterm does not send anything for Ctrl+Shift+E (the `default:` branch of `evaluateKeyboardEvent` excludes ctrl+shift), so COL-08 AC2 holds off macOS too; all worktrees load for every project in `reloadProjects`, so collapse-all gets every listed worktree. One note that is not a finding: ⌘⇧E with no projects still calls `savePrefs` (the expand branch clears both lists), which has no visible effect.

Round 2 note (orchestrator): fixes 3 and 4 moved the rules out of `Sidebar.tsx` into `allToggled` and `worktreeClick` in `src/shared/sidebarCollapse.ts`, so mutations 2 and 3 in `mutations.json` now target those functions with the same intent (collapse-all skips what the eye filter hides; every click counts as a click on the worktree on screen).

## Mutations injected

| Mutation | Location | Killed |
| --- | --- | --- |
| C8 Shift no longer required off macOS (Ctrl+E matches) | `src/shared/shortcuts.ts:21` | no |
| C5/C6 collapse-all skips worktrees the eye filter hides | `src/renderer/src/features/sidebar/Sidebar.tsx:42` | no |
| C1 every worktree click counts as a click on the open one | `src/renderer/src/features/sidebar/Sidebar.tsx:407` | no |
