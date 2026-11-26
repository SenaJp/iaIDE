# New Chat Picker Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - the menu contents are a pure function in `src/shared/menus.ts` (L-001); picking or creating the main-branch folder is `WorktreeService.mainBranchPath` in `src/main/services/git.ts`, reusing `defaultBranchFrom`, behind a new `worktrees:mainBranch` channel; `Sidebar.tsx` only shows the menu, calls the channel, reloads the project's worktrees and opens the terminal
**Status**: Done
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

- [x] `tests/worktrees.test.ts` covers: principal on `main`; another worktree on `main`; principal on a feature branch (worktree created, principal branch unchanged, second call reuses it); `origin/HEAD` → `develop` beats `main`; branch only on the remote; no principal branch; folder already on disk
- [x] Gate check passes: `npm run typecheck && npm test`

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

- [x] Gate check passes: `npm run typecheck && npm test`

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

- [x] Header matches `.specs/features/new-chat-picker/captures/sidebar-projetos.png` with the `+` after the eye
- [x] Gate check passes: `npm run typecheck && npm test`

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

**C10** - An empty folder already at the target path rejects with "Diretório já existe: <dir>" and stays empty (NC-10, AC 10; edge case 4)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat refuses an existing folder"`

**C11** - Closing the menu opens no chat and creates nothing (NC-11, AC 11)
Proof: walk - abrir o menu e apertar Esc: nenhum terminal novo, nenhuma worktree nova

**C12** - The created worktree shows in the sidebar without restart (NC-12, AC 12)
Proof: walk - após C4 num projeto sem worktree na main, a linha `main` aparece no projeto na hora

**C13** - Branch only on the remote → local branch tracking `origin/<branch>` (NC-06, edge case 1)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat tracks a remote-only branch"`

**C14** - A second call reuses the created worktree (NC-05, independent test)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat reuses the created worktree"`

**C15** - With local `main` and `master` and no `origin/HEAD`, the chat goes to `main` (NC-08, AC 8)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat prefers main over master"`

**C16** - With only `master`, the chat goes to `master` (NC-08, AC 8)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat uses master when there is no main"`

**C17** - A principal branch with `/` gets a folder with `-` and keeps the branch name as title (NC-06, AC 6)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat replaces slashes in the folder name"`

**C18** - A worktree on the principal branch whose folder is gone is pruned and the main worktree is created again (NC-13, AC 13)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat recreates a worktree whose folder is gone"`

**C19** - A principal chosen in "Branch principal…" wins over detection (NC-08, AC 8)
Proof: `npx vitest run tests/worktrees.test.ts -t "main branch chat follows the chosen principal"`

---

## Handoff

**Settled mid-build:** 2026-11-26, after the Verifier: F4 → "Limpar e recriar (Recomendado)" (NC-13); screens diff on the project plate → "Sim, placa é o certo (Recomendado)" (AD-001); after merging `principal-branch` from main → "Usar a escolhida (Recomendado)" (NC-08 follows the project's chosen principal)
**Dispatched:** 4 tasks, one batch, executed inline; Verifier (round 1) and screens sub-agent (round 1) in parallel at `HEAD` 1042708 after `check_proofs.py` (15 pass, C1 waiting on screens.md) - both returned; screens round 2 on the project-plate row (approved as AD-001) at `HEAD` after `docs(new-chat-picker): close verifier findings`
**Walked:** 2026-11-26, built app (`npx electron-vite preview` from the worktree with `ELECTRON_RENDERER_URL` unset), `IAIDE_USER_DATA=<scratch>/wncp/profile` (fresh) and `IAIDE_DRIVER=<scratch>/wncp/driver.js` (scratch = this session's scratchpad). Data: three scratch repos added with `projects:add` - `Alfa` (one empty commit on `main`, then `checkout -b feat`: principal on `feat`, no worktree on `main`), `Beta` (on `main`), `Solo` (`init -b trunk`: no main/master); `sidebarRunningOnly: true` set through `preferences:set` and reload. Window 1386x920 content, sidebar widened to 386 css px (the capture's 772 px at 2x) with two ArrowRight steps on the panel separator. Every click on `+` is a real mouse event (`sendInputEvent`); the native menu cannot be clicked by script, so `Menu.buildFromTemplate` is stubbed to record its labels and click the item by label. Olho ligado e nada rodando: a lista mostra só "Nenhum chat em execução"; o cabeçalho tem, nesta ordem, "Mostrar todos os chats", "Novo chat em um projeto", "Adicionar projeto" (C1). Menu: `["Alfa","Beta","Solo"]`, all three although the filter hides them (NC-02). Dismissed: no terminal, worktrees unchanged, view stays on Visão geral (C11). Picked Alfa: worktree `main` (temporária) at `<profile>/worktrees/Alfa/main` appears under Alfa at once (C12), a new `claude` terminal opens there and the view is that worktree (C4); `git -C Alfa branch --show-current` is still `feat` (NC-07). Picked Alfa again: second terminal in the same `main` worktree, no new one. Picked Beta: terminal opens in `Beta` (principal, on main), no worktree created. Picked Solo: no terminal, sidebar shows "Solo não tem branch main/master" (NC-09). Picture `captures/sidebar-projetos.running.png` (386x503 css px, from the "Projetos" header down, mouse moved away) taken right after picking Alfa; final version retaken after screens round 2 at the capture's own 772x1006 by launching `npx electron . --force-device-scale-factor=2` (dpr 2), same driver, fresh profile - same layout as the 1x picture the screens sub-agent judged. Re-walked 2026-11-26 after merging `main` (feature `principal-branch`) and switching NC-08 to the project's effective principal: same driver, fresh profile, dpr 2 - every step as before; the created `main` worktree of Alfa now also carries the `principal` tag from `principal-branch` (it is Alfa's principal), header and menu unchanged. The picture was retaken from this build; the screens sub-agent judged the pre-merge one (rounds closed, no third round). Log `<scratch>/wncp/walk.log`, shots `<scratch>/wncp/shots/`.
**Note:** one `npm test` run before the T4 commit reported 1 failed test (output not kept; the commit chain checked only the grep); 13 reruns at that `HEAD` were all green (429 passed, 1 skipped). T4 changes only `Sidebar.tsx`, which no test imports.

---

## Phase Execution Map

```
Phase 1:  T1 ------→ T2 ------→ T3 ------→ T4
```
