# Project Pin Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - same pattern as `projects.color` (migration + `ProjectService` + IPC + optimistic renderer update); ordering rule in `src/shared/projects.ts`
**Status**: In Progress
**Approved**: 2026-11-05 - user: "sim"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/worktrees.test.ts`, `tests/menus.test.ts`, `vitest.config.mts`. Confirmed lesson L-001 applied: the sidebar ordering rule lives in a pure shared function with a unit test.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Project persistence (`src/main/db`, `src/main/services/git.ts`) | unit | pin, unpin, unknown id, reopen, migration of an old database | `tests/*.test.ts` | `npx vitest run` |
| Shared ordering and menu builders (`src/shared/*.ts`) | unit | 1:1 to PIN-01, PIN-02, PIN-05 and every listed edge case, both sides of each rule | `tests/*.test.ts` | `npx vitest run` |
| Renderer pin action without React (`src/renderer/src/features/sidebar/projectPin.ts`) | unit | optimistic update, saved call, reload on failure | `tests/*.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| React components (`src/renderer/**/*.tsx`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After type changes, IPC wiring or components | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Persistence, rules and sidebar

```
T1 → T2 → T3 → T4 → T5 → T6
```

---

## Task Breakdown

### T1: Persist the project pin

**What**: Migration `ALTER TABLE projects ADD COLUMN pinned_at INTEGER`; `Project.pinnedAt: number | null`; `ProjectService.list` returns it; `ProjectService.setPinned(id, pinned)` stores `Date.now()` or null.
**Where**: `src/main/services/git.ts`
**Depends on**: None
**Reuses**: `setColor`, migration list in `src/main/db/index.ts`
**Requirement**: PIN-03, PIN-04, PIN-07, PIN-08

**Done when**:

- [x] `tests/projects.test.ts` covers pin with the current time, unpin to null, unknown id changing nothing, pin surviving a reopen, migration of a database without the column
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T2: IPC channel `projects:setPinned`

**What**: `'projects:setPinned': (id, pinned) => void` in `IpcApi` and its handler calling `projects.setPinned`.
**Where**: `src/main/index.ts`
**Depends on**: T1
**Reuses**: `projects:setColor` handler
**Requirement**: PIN-03, PIN-04

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T3: Sidebar project order

**What**: Pure `sortProjects(projects)`: pinned first by `pinnedAt` descending, then unpinned by name ignoring case.
**Where**: `src/shared/projects.ts`
**Depends on**: T2
**Reuses**: `COLLATE NOCASE` order of `ProjectService.list`
**Requirement**: PIN-05

**Done when**:

- [x] `tests/project-pin.test.ts` covers mixed, all pinned, none pinned, case-only name differences
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T4: Pin item in the project menu

**What**: `projectMenu({ expanded, color, pinned })` adds `pin` - "Fixar no topo" / "Desafixar" - after the separator that follows "Cor", before "Recolher"/"Expandir".
**Where**: `src/shared/menus.ts`
**Depends on**: T3
**Reuses**: pin labels of `chatMenu`
**Requirement**: PIN-01, PIN-02

**Done when**:

- [x] `tests/menus.test.ts` order test updated; label test for pinned and unpinned
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T5: Renderer pin action

**What**: `pinProject(id, pinned, deps)` sets `pinnedAt` optimistically in the store, saves through `projects:setPinned`, and reloads the projects when saving fails; deps injected so it runs without `window`.
**Where**: `src/renderer/src/features/sidebar/projectPin.ts`
**Depends on**: T4
**Reuses**: `setProjectColor` in `Sidebar.tsx`
**Requirement**: PIN-03, PIN-04, PIN-09

**Done when**:

- [x] `tests/project-pin.test.ts` covers pin moving the project above unpinned ones, unpin returning it to name order, reload on a failed save
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T6: Sidebar pin controls

**What**: Sidebar renders `sortProjects(projects)`; project menu dispatches `pin`; hover button "Fixar no topo"/"Desafixar" on the project row; pin icon next to a pinned project's name.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx`
**Depends on**: T5
**Reuses**: `Pin`/`PinOff` icons and hover pattern of `ChatList.tsx`, `IconButton`
**Requirement**: PIN-01, PIN-03, PIN-04, PIN-05, PIN-06

**Done when**:

- [x] Walk: three projects a, b, c; pin c then b → b, c, a; restart → same; unpin b → c, a, b; pin icon on pinned rows only
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Project menu item reads "Fixar no topo" when unpinned and "Desafixar" when pinned (PIN-01, AC 1)
Proof: `npx vitest run tests/menus.test.ts -t "project pin label"`

**C2** - Project menu order: Nova demanda…, —, Abrir em ▸, Copiar caminho, Cor ▸, —, Fixar no topo, Recolher, —, Remover do IAide… (PIN-02, AC 2)
Proof: `npx vitest run tests/menus.test.ts -t "project menu items in order"`

**C3** - `setPinned(id, true)` stores a `pinnedAt` between the times before and after the call (PIN-03, AC 3)
Proof: `npx vitest run tests/projects.test.ts -t "pins a project with the current time"`

**C4** - Pinning from the sidebar puts the project before every unpinned one (PIN-03, AC 3)
Proof: `npx vitest run tests/project-pin.test.ts -t "pinning moves the project above unpinned ones"`

**C5** - `setPinned(id, false)` stores null (PIN-04, AC 4)
Proof: `npx vitest run tests/projects.test.ts -t "unpins a project"`

**C6** - Unpinning from the sidebar returns the project to its name position among unpinned ones (PIN-04, AC 4)
Proof: `npx vitest run tests/project-pin.test.ts -t "unpinning returns the project to name order"`

**C7** - Order is pinned by `pinnedAt` descending, then unpinned by name ignoring case (PIN-05, AC 5)
Proof: `npx vitest run tests/project-pin.test.ts -t "pinned first newest pin first then by name"`

**C8** - "api" sorts before "Billing"; all pinned sorts by `pinnedAt` only; none pinned sorts by name (PIN-05, edge cases)
Proof: `npx vitest run tests/project-pin.test.ts -t "order edge cases"`

**C9** - A pinned project shows a pin icon next to its name; an unpinned one does not (PIN-06, AC 6)
Proof: walk - pin one of two projects; only its row shows the pin icon

**C10** - The hover button and the menu item pin and unpin the project (PIN-03, PIN-04, AC 3-4)
Proof: walk - hover "Fixar no topo" on charlie and bravo moves them to the top; menu "Desafixar" on bravo and hover "Desafixar" on charlie return them to name order; menu "Fixar no topo" on alpha moves it to the top

**C11** - A reopened database returns the stored `pinnedAt`, and null for never-pinned projects (PIN-07, AC 7)
Proof: `npx vitest run tests/projects.test.ts -t "pin survives reopening"`

**C12** - Opening a database without `pinned_at` adds the column and every existing project reads `pinnedAt` null (PIN-08, AC 8)
Proof: `npx vitest run tests/projects.test.ts -t "migrates an old database"`

**C13** - A failed save reloads the projects from disk (PIN-09, AC 9)
Proof: `npx vitest run tests/project-pin.test.ts -t "reloads when saving fails"`

**C14** - `setPinned` with an unknown id changes no project (PIN-03, edge case)
Proof: `npx vitest run tests/projects.test.ts -t "unknown id changes nothing"`

**C15** - Unpinned names sort ignoring accent and case in `pt-BR`: zeta, Ábaco, beta, Écho, delta, abc → Ábaco, abc, beta, delta, Écho, zeta; Eco/éco/eco get one order from any input order (PIN-10, AC 10)
Proof: `npx vitest run tests/project-pin.test.ts -t "accented names sort next to their letter"`

**C16** - The menu item and the hover button ask for the opposite of the project's pin: unpinned → pin, pinned (even at 0) → unpin (PIN-03, PIN-04, AC 3-4)
Proof: `npx vitest run tests/project-pin.test.ts -t "the pin control asks for the opposite state"`

---

## Handoff

**Settled mid-build:** none. T4 also passes `pinned` to the existing `projectMenu` call in `Sidebar.tsx` so the tree typechecks between commits; dispatch of `pin` lands in T6. Verifier finding on accents, 2026-11-05: user chose "Acento junto da letra (Recommended)" → PIN-10, C15. The menu/hover target moved into `pinTarget` (C16); the Verifier's Sidebar mutation is re-pointed at that helper, the same mutation at the rule's new home.
**Dispatched:** Verifier (validate.md) at `e6ef4f6` - returned (FAIL, 3 findings)
**Walked:** 2026-11-05, built app (`npm run build`) launched with `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk/profile` and `IAIDE_DRIVER=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk/driver.js` (stubs `menu:popup` to log the items and answer an id; hover clicks hit the row's real button). Projects alpha, bravo, charlie added from scratch repos in `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk/repos`. Start: alpha, bravo, charlie. Hover "Fixar no topo" on charlie → charlie📌, alpha, bravo; on bravo → bravo📌, charlie📌, alpha (`shots/a-hover-bravo.png`: pin icon next to pinned names, pin button beside trash and + on hover). Restart (phase b, same profile) → bravo📌, charlie📌, alpha (`shots/b-restart.png`). Right-click bravo: menu Nova demanda…, —, Abrir em, Copiar caminho, Cor, —, Desafixar, Recolher, —, Remover do IAide…; Desafixar → charlie📌, alpha, bravo. Right-click alpha shows "Fixar no topo". Hover "Desafixar" on charlie → alpha, bravo, charlie. Menu "Fixar no topo" on alpha → alpha📌, bravo, charlie (`shots/b-final.png`). Log: `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/00a581ce-062d-4eb7-8880-39edea60543c/scratchpad/walk/walk.log`.

---

## Phase Execution Map

```
Phase 1:  T1 → T2 → T3 → T4 → T5 → T6
```
