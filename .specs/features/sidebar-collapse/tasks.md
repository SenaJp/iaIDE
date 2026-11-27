# Sidebar Collapse Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - what is collapsed lives in `Preferences` (`collapsedProjects`, `collapsedChats`, string lists saved like `sidebarRunningOnly`), replacing the store's in-memory `expanded`; every rule (open/closed, worktree click, button label, collapse/expand all, hint, ⌘⇧E) is a pure function in `src/shared/sidebarCollapse.ts` / `src/shared/shortcuts.ts` (L-001); `Sidebar.tsx`, `ChatList` and `App.tsx` only read prefs, call the rules and `savePrefs`
**Status**: Done
**Approved**: 2026-11-27 - user: "Sim"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Samples: `tests/shortcuts.test.ts`, `tests/chat-cards.test.ts`, `vitest.config.mts`. Confirmed lesson L-001 applied: every rule that decides what the sidebar shows lives in `src/shared/` with unit tests.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Preferences defaults (`src/shared/preferences.ts`) | unit | COL-07 default, backfill, invalid values | `tests/sidebar-collapse.test.ts` | `npx vitest run` |
| Collapse rules (`src/shared/sidebarCollapse.ts`) | unit | COL-01 to COL-06, both sides of each rule, edge cases | `tests/sidebar-collapse.test.ts` | `npx vitest run` |
| Shortcut rules (`src/shared/shortcuts.ts`) | unit | COL-08 key match and label | `tests/sidebar-collapse.test.ts` | `npx vitest run` |
| React components (`src/renderer/**/*.tsx`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Build | After type changes or components | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Rules and preferences

```
T1 → T2 → T3
```

### Phase 2: Sidebar and shortcut

```
T4 → T5
```

---

## Task Breakdown

### T1: Persist what is collapsed

**What**: `Preferences.collapsedProjects: string[]` (project ids) and `collapsedChats: string[]` (worktree paths), `[]` by default; `withDefaults` keeps only string entries and gives `[]` for anything but an array.
**Where**: `src/shared/preferences.ts` (type in `src/shared/types.ts`)
**Depends on**: None
**Reuses**: `withDefaults` backfill
**Requirement**: COL-07

**Done when**:

- [x] `tests/sidebar-collapse.test.ts` covers default, backfill of an old object, non-array and mixed arrays
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T2: Collapse rules

**What**: `projectOpen(prefs, id)`, `chatsOpen(prefs, path)`, `withProjectOpen(prefs, id, open)`, `afterWorktreeClick(prefs, path, viewing)` (same worktree flips its chats; another one shows them), `worktreeHint(prefs, path)`, `collapseAllLabel(prefs, projectIds)` (`null` without projects), `withAllToggled(prefs, projectIds, worktreePaths)` (collapses projects and chats while any project is open, else expands both).
**Where**: `src/shared/sidebarCollapse.ts`
**Depends on**: T1
**Reuses**: `Preferences`
**Requirement**: COL-01, COL-02, COL-03, COL-04, COL-05, COL-06

**Done when**:

- [x] `tests/sidebar-collapse.test.ts` covers each COL-01 to COL-06 rule and both edge cases
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T3: ⌘⇧E key

**What**: `isCollapseAllKey(e, platform)` (⌘⇧E on macOS, Ctrl+Shift+E elsewhere, no Option/Alt, no auto-repeat) and `collapseAllShortcut(platform)` ("⌘⇧E" / "Ctrl+Shift+E") for the button label.
**Where**: `src/shared/shortcuts.ts`
**Depends on**: T2
**Reuses**: `KeyLike`, pattern of `isToggleSidebarKey`
**Requirement**: COL-08

**Done when**:

- [x] `tests/sidebar-collapse.test.ts` covers match, every non-matching modifier, repeat, both platforms, both labels
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T4: Sidebar wiring

**What**: Button next to the eye with `collapseAllLabel` + shortcut, icon by state, hidden without projects, calls exported `toggleAllCollapsed()`; `ProjectGroup` reads `projectOpen` and saves `withProjectOpen` (also in `addProject`); `Strip` click saves `afterWorktreeClick`, `title` from `worktreeHint`, `ChatList` rendered only when `chatsOpen`; store `expanded` / `toggleProject` removed.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx` (store field removal in `src/renderer/src/store.ts`)
**Depends on**: None (runs after Phase 1)
**Reuses**: `savePrefs`, `IconButton`, lucide icons
**Requirement**: COL-01, COL-03, COL-04, COL-05, COL-06, COL-07

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T5: ⌘⇧E in the window

**What**: The capture-phase `keydown` in `App.tsx` also handles `isCollapseAllKey` → `preventDefault` + `toggleAllCollapsed()`.
**Where**: `src/renderer/src/App.tsx`
**Depends on**: T4
**Reuses**: existing ⌘B listener
**Requirement**: COL-08

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Clicking the open worktree flips its chats hidden/shown; clicking another worktree shows its chats and leaves the first as it was (COL-01, P1 worktree AC 1-3)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "worktree click"` (also selects "worktree click on what is on screen")

**C2** - A worktree nobody collapsed, also one that appears after collapse-all, shows its chats (COL-02, P1 worktree AC 4, edge case 1)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "chats open by default"`

**C3** - The open worktree's hint reads "Clique de novo para recolher as conversas" with chats shown and "Clique de novo para mostrar as conversas" with chats hidden (COL-03, P1 worktree AC 5)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "worktree hint"`

**C4** - The button reads "Recolher tudo" while any project is open, "Expandir tudo" when all are collapsed, and is absent without projects (COL-04, P1 recolher AC 1-2, 7)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "collapse all label"`

**C5** - Collapse-all collapses every given project and expand-all opens every one, keeping other preferences; ids not in the list do not change the label; on the sidebar state it reaches every registered project and worktree with the eye filter on (COL-05, P1 recolher AC 3, 5, edge case 2)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "toggle all"`

**C6** - Collapse-all hides the chats of every given worktree; expand-all shows them all (COL-06, P1 recolher AC 4, 6)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "toggle all chats"`

**C7** - Default and old stored preferences give empty collapsed lists; a non-array gives `[]`; a list with any non-string entry gives `[]`; a list of strings is kept (COL-07, P2 lembrar AC 1-3)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "collapsed preferences"`

**C8** - ⌘⇧E (Ctrl+Shift+E off macOS) matches; without Shift, with Option/Alt, the other platform's modifier, another key or auto-repeat it does not; label suffix is "⌘⇧E" / "Ctrl+Shift+E" (COL-08, P2 atalho AC 1, 3, 4)
Proof: `npx vitest run tests/sidebar-collapse.test.ts -t "collapse all key"`

**C9** - In the app: click on the open worktree hides and shows its cards with the hint; the button next to the eye collapses everything, a project expanded by hand shows worktrees without cards, "Expandir tudo" restores all; the state survives a restart; ⌘⇧E with the terminal focused toggles and types nothing (COL-01, COL-03 to COL-08)
Proof: `walk - worktree click twice, collapse all, expand one project, expand all, restart, ⌘⇧E in terminal`

---

## Handoff

**Dispatched:** Verifier (validate.md) at `f504cee`
**Walked:** 2026-11-27, dev app from this worktree (`electron-vite dev --remoteDebuggingPort 9344`) with `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/b8afe985-5900-4782-904a-025adc9b1f42/scratchpad/iaide-data`, driven over CDP by `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/b8afe985-5900-4782-904a-025adc9b1f42/scratchpad/walk/cdp.mjs`. Projects added through `projects:add`: `/Users/joaopedrogomes/sites/iaIDE` (real chats from the index) and `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/b8afe985-5900-4782-904a-025adc9b1f42/scratchpad/repos/beta` (with worktree `beta-wt`). Button "Recolher tudo (⌘⇧E)" next to the eye (`walk/0-start.png`). P1 worktree: click iaIDE `main` → opens, 6 cards, title "Clique de novo para recolher as conversas"; click again → 0 cards, title "Clique de novo para mostrar as conversas" (`walk/2-chats-hidden.png`). P1 recolher tudo: button → sidebar shows only "beta" and "iaIDE" plates, label "Expandir tudo (⌘⇧E)" (`walk/3-collapsed.png`); iaIDE opened by hand → worktrees `main` and `feat/sidebar-collapse` without cards, label back to "Recolher tudo" (`walk/4-hand-expanded.png`). P2 lembrar: collapse all, `preferences:get` lists both project ids and the 4 worktree paths; app killed and relaunched on the same profile → only plates, label "Expandir tudo" (`walk/5-after-restart.png`). "Expandir tudo" → every worktree back, iaIDE `main` with its 6 cards (`walk/6-expanded.png`). P2 atalho: "Abrir shell" in iaIDE `main`, xterm textarea focused, ⌘⇧E via `Input.dispatchKeyEvent` → all collapsed, focus still in the terminal, terminal text unchanged (`walk/7-key-collapsed.png`); ⌘⇧E again → all expanded, terminal unchanged.
