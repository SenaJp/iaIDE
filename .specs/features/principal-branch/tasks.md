# Principal Branch Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline below
**Status**: Approved
**Approved**: 2026-11-26 - user: "sim"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

Design notes:
- `src/shared/principalBranch.ts` (pure, no DOM, lesson L-001): `PrincipalInfo = { branch: string | null; chosen: string | null; detected: string | null; exists: boolean }`; `effectivePrincipal(chosen, detected)`; `principalRows(list: Worktree[], info: PrincipalInfo | null): SidebarRow[]` where a row is `{ kind: 'worktree'; wt; principal: boolean }` or `{ kind: 'missing'; branch; exists: boolean }`; `automaticLabel(detected)`; `checkoutConfirm(current: string | null, principal, terminals)` returning the confirmation text.
- `projects.principal_branch TEXT` column (migration); `Project.principalBranch`; `ProjectService.setPrincipal(id, branch | null)` checks `refs/heads/<branch>` and throws "Branch local não encontrada: {nome}".
- `WorktreeService.principal(projectId): Promise<PrincipalInfo>` holds the detection now inline in `sweepMerged` (`origin/HEAD` → `main` → `master`, via `defaultBranchFrom`); `sweepMerged` uses it and skips a project whose principal does not exist locally. `WorktreeService.branches(projectId)` lists `refs/heads` for the dialog. `WorktreeService.checkoutPrincipal(projectId)` refuses a dirty root, then `git checkout <principal>` in the root.
- IPC: `projects:setPrincipal`, `worktrees:principal`, `worktrees:branches`, `worktrees:checkoutPrincipal`. Renderer store gets `principals[projectId]`, loaded by `reloadProjects` next to `worktrees:list`.
- Sidebar renders `principalRows`; the `principal` badge goes by `row.principal` (not `isMain`); trash and "Remover worktree" still go by `isMain`. The `missing` row is a new `MissingPrincipalStrip`. `PrincipalBranchDialog` follows `NewDemandDialog` (field with `datalist`, `ErrorNote`).

---

## Test Coverage Matrix

> Guidelines found: none - strong defaults applied. Samples: `tests/projects.test.ts`, `tests/menus.test.ts`, `tests/worktree-cleanup-service.test.ts`, `tests/project-badge-service.test.ts`. Lesson L-001 applied: every rule the sidebar shows lives in `src/shared/principalBranch.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/principalBranch.ts`, `src/shared/menus.ts`) | unit | 1:1 to PRB-01, 02, 06, 10-16, 20, 21; every edge case | `tests/principal-branch.test.ts`, `tests/menus.test.ts` | `npx vitest run` |
| Project service (`ProjectService`) | unit (real git repo + SQLite file) | Save, clear, reject, survives a reopened DB | `tests/principal-branch-service.test.ts` | `npx vitest run` |
| Worktree service (`WorktreeService`) | unit (real git repo) | Detection, branches, checkout happy + dirty + git error, sweep against chosen principal | `tests/principal-branch-service.test.ts` | `npx vitest run` |
| IPC contract, store, React | none | build gate + walk | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Rules, storage, screens

```
T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8
```

---

## Task Breakdown

### T1: Principal rules

**What**: `PrincipalInfo`, `effectivePrincipal`, `principalRows`, `automaticLabel`, `checkoutConfirm`.
**Where**: `src/shared/principalBranch.ts`
**Depends on**: None
**Reuses**: `Worktree` (`src/shared/types.ts`)
**Requirement**: PRB-02, PRB-06, PRB-10, PRB-11, PRB-12, PRB-14, PRB-15, PRB-16, PRB-20, PRB-21

**Done when**:

- [x] `tests/principal-branch.test.ts` covers checks C2, C6, C9-C14, C17, C18
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(principal-branch): pure rules for the principal row`

---

### T2: Principal storage

**What**: Migration `ALTER TABLE projects ADD COLUMN principal_branch TEXT`; `Project.principalBranch`; `ProjectService.list` maps it; `setPrincipal(id, branch | null)` validates the local branch.
**Where**: `src/main/services/git.ts` (modify)
**Depends on**: T1
**Reuses**: `setEmoji` pattern, migrations list in `src/main/db/index.ts`
**Requirement**: PRB-03, PRB-04, PRB-05, PRB-07

**Done when**:

- [x] `tests/principal-branch-service.test.ts` covers C3, C4, C5, C7
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(principal-branch): store the chosen principal per project`

---

### T3: Effective principal and cleanup

**What**: `WorktreeService.principal` and `WorktreeService.branches`; `sweepMerged` uses `principal` and skips a project whose principal is not a local branch.
**Where**: `src/main/services/git.ts` (modify)
**Depends on**: T2
**Reuses**: `defaultBranchFrom`, `cleanupVerdict`
**Requirement**: PRB-06, PRB-30, PRB-31, PRB-32

**Done when**:

- [x] `tests/principal-branch-service.test.ts` covers C8, C21, C22, C23
- [x] `tests/worktree-cleanup-service.test.ts` still passes unchanged
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(principal-branch): cleanup measures against the effective principal`

---

### T4: Checkout in the root folder

**What**: `WorktreeService.checkoutPrincipal(projectId)`: refuses a dirty root with the PRB-23 message, then `git checkout <principal>` in the root; a git failure surfaces git's message.
**Where**: `src/main/services/git.ts` (modify)
**Depends on**: T3
**Reuses**: `status`, `list`
**Requirement**: PRB-22, PRB-23, PRB-24

**Done when**:

- [x] `tests/principal-branch-service.test.ts` covers C19, C20, C20b
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(principal-branch): check out the principal in the root folder`

---

### T5: Project menu item

**What**: "Branch principal…" (`id: 'principal'`) right after "Cor" in `projectMenu`.
**Where**: `src/shared/menus.ts` (modify)
**Depends on**: T4
**Reuses**: `projectMenu`
**Requirement**: PRB-01

**Done when**:

- [x] `tests/menus.test.ts` covers C1
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(principal-branch): project menu item`

---

### T6: IPC and store

**What**: Channels `projects:setPrincipal`, `worktrees:principal`, `worktrees:branches`, `worktrees:checkoutPrincipal` in the contract and `src/main/index.ts`; store `principals` loaded by `reloadProjects`.
**Where**: `src/shared/types.ts` (modify)
**Depends on**: T5
**Reuses**: `projects:setEmoji`, `worktrees:refs` wiring
**Requirement**: PRB-17

**Done when**:

- [x] `npm run typecheck` passes

**Tests**: none
**Gate**: build
**Commit**: `feat(principal-branch): wire principal channels and store`

---

### T7: Sidebar principal rows

**What**: `ProjectGroup` renders `principalRows`; badge by `row.principal`; `MissingPrincipalStrip` with "Sem pasta aberta" + "Fazer checkout na pasta raiz" (confirm via `checkoutConfirm`, then `worktrees:checkoutPrincipal`, errors shown) or "Branch não encontrada".
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx` (modify)
**Depends on**: T6
**Reuses**: `Strip`, `dialog:confirm`
**Requirement**: PRB-10, PRB-13, PRB-14, PRB-15, PRB-20, PRB-22, PRB-24, PRB-25

**Done when**:

- [ ] Walk of C9, C12, C19 on a test repo (done in the walk after T8)
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(principal-branch): principal row on top of each project`

---

### T8: Principal branch dialog

**What**: `PrincipalBranchDialog`: field with local branches, "Automática ({detectada})", "Salvar"; opened from the menu item; reloads on save.
**Where**: `src/renderer/src/features/sidebar/PrincipalBranchDialog.tsx`
**Depends on**: T7
**Reuses**: `NewDemandDialog`, `Dialog`, `Field`, `ErrorNote`
**Requirement**: PRB-02, PRB-03, PRB-04, PRB-05, PRB-08, PRB-17

**Done when**:

- [ ] Walk of C15, C16 on Coinzz-like test repo (done in the walk after T8)
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `feat(principal-branch): dialog to choose the principal branch`

---

## Checks

**C1** - The project menu shows "Branch principal…" right after "Cor" (PRB-01, AC 1)
Proof: `npx vitest run tests/menus.test.ts -t "principal branch item"`

**C2** - The automatic option reads "Automática (staging)" when detection finds `staging`, and "Automática (nenhuma encontrada)" when it finds none (PRB-02, AC 2)
Proof: `npx vitest run tests/principal-branch.test.ts -t "automatic label"`

**C3** - Saving a local branch stores it as the project's principal (PRB-03, AC 3)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "saves a local branch"`

**C4** - Saving "Automática" clears the stored choice (PRB-04, AC 4)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "clears the choice"`

**C5** - A name that is not a local branch (missing, remote-only, starting with `-`) is refused with "Branch local não encontrada: {nome}" and nothing is stored (PRB-05, AC 5)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "refuses a non-local branch"`

**C6** - The effective principal is the chosen branch; without a choice, the detected one (PRB-06, AC 6)
Proof: `npx vitest run tests/principal-branch.test.ts -t "effective principal"`

**C7** - The chosen principal survives a reopened database (PRB-07, AC 7)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "survives a reopened database"`

**C8** - `principal()` returns the chosen branch over `origin/HEAD`, else `origin/HEAD` → `main` → `master`, and says whether it exists locally (PRB-06, AC 6)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "detects the principal"`

**C9** - A worktree on the principal is the first row and the only one marked principal (PRB-10, AC 1)
Proof: `npx vitest run tests/principal-branch.test.ts -t "worktree on the principal first"`

**C10** - The root on another branch shows no badge (PRB-11, AC 2)
Proof: `npx vitest run tests/principal-branch.test.ts -t "root on another branch"`

**C11** - Order: principal row, then the root when it is not the principal, then the rest in git order (PRB-12, AC 3)
Proof: `npx vitest run tests/principal-branch.test.ts -t "row order"`

**C12** - With no worktree on an existing principal, the first row is `missing` with `exists: true` (PRB-14, AC 5)
Proof: `npx vitest run tests/principal-branch.test.ts -t "missing row for a principal without folder"`

**C13** - A principal that is not a local branch gives a `missing` row with `exists: false` (PRB-15, AC 6)
Proof: `npx vitest run tests/principal-branch.test.ts -t "missing row for a branch not found"`

**C14** - Without an effective principal, no row is marked and the root comes first (PRB-16, AC 7)
Proof: `npx vitest run tests/principal-branch.test.ts -t "no principal"`

**C15** - Opening the dialog shows the stored branch in the field, or "Automática" checked when none is stored (PRB-08, AC 8)
Proof: walk - on a test repo, choose `master`, reopen the dialog: field reads `master`; choose Automática, reopen: Automática checked

**C16** - Saving in the dialog reorders the rows without restarting (PRB-17, AC 8)
Proof: walk - on a test repo with root on `feat/x`, choose `master`: first row becomes `master · principal · Sem pasta aberta` right after saving

**C17** - The confirmation reads "Trocar a pasta raiz de {atual} para {principal}?", with "HEAD destacado" for a detached root (PRB-20, AC 1)
Proof: `npx vitest run tests/principal-branch.test.ts -t "confirm text"`

**C18** - With terminals open in the root, the confirmation adds "{n} terminal(is) aberto(s) na pasta raiz vão continuar nela, já na {principal}." (PRB-21, AC 2)
Proof: `npx vitest run tests/principal-branch.test.ts -t "confirm text with terminals"`

**C19** - Checkout moves the clean root to the principal, and the root becomes the principal row (PRB-22, AC 3)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "checks out the principal in the root"`

**C20** - A dirty root is refused with "A pasta raiz tem {n} arquivo(s) alterados sem commit. Faça commit/stash antes." and keeps its branch (PRB-23, AC 4)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "refuses a dirty root"`

**C20b** - A failing `git checkout` rejects with git's message and the root keeps its branch (PRB-24, AC 5)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "surfaces git's error"`

**C20c** - Cancelling the confirmation runs no git command (PRB-25, AC 6)
Proof: walk - on a test repo, use the button, cancel: `git reflog -1` in the root unchanged

**C21** - The sweep removes a worktree merged into the chosen principal but not into `origin/HEAD` (PRB-30, AC 1)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "sweep uses the chosen principal"`

**C22** - The sweep removes nothing when the principal is not a local branch (PRB-31, AC 2)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "sweep skips a missing principal"`

**C23** - The sweep never removes the worktree of the principal itself (PRB-32, AC 3)
Proof: `npx vitest run tests/principal-branch-service.test.ts -t "sweep keeps the principal worktree"`

**C24** - The root keeps no trash and a disabled "Remover worktree" when it is not the principal (PRB-13, AC 4)
Proof: walk - test repo with root on `feat/x` and `master` chosen: hovering the root row shows no trash; its menu has "Remover worktree…" disabled

---

## Handoff

**Settled mid-build:** none
**Dispatched:** none
**Walked:** none

---

## Phase Execution Map

```
Phase 1:  T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8
```
