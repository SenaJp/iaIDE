# New Chat Picker Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - the menu contents are a pure function in `src/shared/menus.ts` (L-001); picking or creating the main-branch folder is `WorktreeService.mainBranchPath` in `src/main/services/git.ts`, reusing `defaultBranchFrom`, behind a new `worktrees:mainBranch` channel; `Sidebar.tsx` only shows the menu, calls the channel, reloads the project's worktrees and opens the terminal
**Status**: In Progress
**Approved**: 2026-11-26 - user: "sim"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: none (no AGENTS.md/CONTRIBUTING; `vitest.config.mts` has no coverage threshold) - strong defaults applied. Samples: `tests/menus.test.ts`, `tests/worktrees.test.ts` (real git repos in a temp dir), `tests/worktree-cleanup.test.ts`. Confirmed lesson L-001 applied: the menu rule lives in `src/shared/menus.ts` with unit tests.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared menus (`src/shared/menus.ts`) | unit | NC-02, NC-03: order, every project, empty list | `tests/menus.test.ts` | `npx vitest run` |
| Main git service (`src/main/services/git.ts`) | integration (real git in temp dir) | NC-05 to NC-10 and every listed edge case, success and error paths | `tests/worktrees.test.ts` | `npx vitest run` |
| IPC channel types / handlers (`src/shared/types.ts`, `src/main/index.ts`) | none | build gate only | - | `npm run typecheck` |
| React components (`src/renderer/**/*.tsx`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Build | After type changes or components | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Rules, service, wiring and button

```
T1 → T2 → T3 → T4
```

---

## Task Breakdown

### T1: Project picker menu

**What**: `newChatMenu(projects: Project[]): MenuItem[]` - one item `project:<id>` per project labelled with its name, in `sortProjects` order; with no projects a single disabled item "Nenhum projeto".
**Where**: `src/shared/menus.ts`
**Depends on**: None
**Reuses**: `sortProjects` in `src/shared/projects.ts`, `MenuItem`
**Requirement**: NC-02, NC-03

**Done when**:

- [x] `tests/menus.test.ts` covers order (pinned first, then name), ids and labels, and the empty list
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build
**Commit**: `feat(new-chat-picker): project picker menu`

---

### T2: Main-branch folder for a project

**What**: `WorktreeService.mainBranchPath(projectId): Promise<string>` - principal branch from `origin/HEAD`, local `main`, local `master` (`defaultBranchFrom`); returns the worktree already on it, else `git worktree add <worktreesRoot>/<branch with / → -> <branch>` saved as ephemeral with title = branch; throws "<projeto> não tem branch main/master" without a principal branch; never runs `checkout`.
**Where**: `src/main/services/git.ts`
**Depends on**: T1
**Reuses**: `defaultBranchFrom` (`src/shared/worktreeCleanup.ts`), `list`, `worktreesRoot`, the `worktree_meta` insert of `create`
**Requirement**: NC-05, NC-06, NC-07, NC-08, NC-09, NC-10

**Done when**:

- [ ] `tests/worktrees.test.ts` covers: principal on `main`; another worktree on `main`; principal on a feature branch (worktree created, principal branch unchanged, second call reuses it); `origin/HEAD` → `develop` beats `main`; branch only on the remote; no principal branch; folder already on disk
- [ ] Gate check passes: `npm run typecheck && npm test`

**Tests**: integration
**Gate**: build
**Commit**: `feat(new-chat-picker): find or create the main-branch worktree`

---

### T3: `worktrees:mainBranch` channel

**What**: IPC channel `worktrees:mainBranch(projectId) => string` calling `mainBranchPath`.
**Where**: `src/shared/types.ts`, `src/main/index.ts`
**Depends on**: T2
**Reuses**: the `worktrees:*` handler map
**Requirement**: NC-04

**Done when**:

- [ ] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build
**Commit**: `feat(new-chat-picker): expose main-branch folder over IPC`

---

### T4: "Novo chat em um projeto" button

**What**: `Plus` IconButton "Novo chat em um projeto" between the eye and "Adicionar projeto"; click → `menu:popup` with `newChatMenu`; on `project:<id>` → `worktrees:mainBranch`, reload that project's worktrees, `openTerminal(path, 'new')`; errors go to the sidebar error area; dismiss does nothing.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx`
**Depends on**: T3
**Reuses**: `IconButton`, `call('menu:popup')`, `openTerminal`, `setError`/`errorText`
**Requirement**: NC-01, NC-04, NC-11, NC-12

**Done when**:

- [ ] Header matches `.specs/features/new-chat-picker/captures/sidebar-projetos.png` with the `+` after the eye
- [ ] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build
**Commit**: `feat(new-chat-picker): new-chat button in the projects header`

---

## Checks

**C1** - The header shows `+` "Novo chat em um projeto" after the eye and before "Adicionar projeto", as in the capture (NC-01, AC 1)
Proof: browser captures/sidebar-projetos.running.png

**C2** - The menu lists every project by name, pinned first then by name (NC-02, AC 2)
Proof: `npx vitest run tests/menus.test.ts -t "new chat menu lists every project in sidebar order"`

**C3** - With no projects the menu is one disabled "Nenhum projeto" (NC-03, AC 3)
Proof: `npx vitest run tests/menus.test.ts -t "new chat menu without projects"`

**C4** - Picking a project opens a new Claude chat in its main-branch folder and shows that worktree (NC-04, AC 4)
Proof: walk - olho ligado, `+` → projeto escondido: aparece a worktree na barra e um terminal `claude` novo nela, na view dessa worktree

**C5** - A worktree already on the principal branch is used, nothing created (NC-05, AC 5)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat uses the worktree already on main"`

**C6** - No worktree on the principal branch → an ephemeral worktree at `<root>/<projeto>/main` titled `main` (NC-06, AC 6)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat creates an ephemeral main worktree"`

**C7** - The principal worktree keeps its branch after NC-06 (NC-07, AC 7)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat leaves the principal branch alone"`

**C8** - `origin/HEAD` names the principal branch before `main`/`master` (NC-08, AC 8)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat follows origin HEAD"`

**C9** - Without `origin/HEAD`, `main` and `master` → error "<projeto> não tem branch main/master" (NC-09, AC 9)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat without a principal branch"`

**C10** - A failed `worktree add` (folder on disk) rejects and leaves the folder (NC-10, AC 10)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat refuses an existing folder"`

**C11** - Closing the menu opens no chat and creates nothing (NC-11, AC 11)
Proof: walk - abrir o menu e apertar Esc: nenhum terminal novo, nenhuma worktree nova

**C12** - The created worktree shows in the sidebar without restart (NC-12, AC 12)
Proof: walk - após C4 num projeto sem worktree na main, a linha `main` aparece no projeto na hora

**C13** - Branch only on the remote → local branch tracking `origin/<branch>` (NC-06, edge case 1)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat tracks a remote-only branch"`

**C14** - A second call reuses the created worktree (NC-05, independent test)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat reuses the created worktree"`

---

## Handoff

**Settled mid-build:** none
**Dispatched:** none
**Walked:** none

---

## Phase Execution Map

```
Phase 1:  T1 ------→ T2 ------→ T3 ------→ T4
```
