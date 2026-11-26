# Old Cleanup Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline below (rules in `src/shared/cleanup.ts`, git facts in `WorktreeService`, orchestration in `CleanupService` with injected deps, renderer dialog)
**Status**: Done
**Approved**: 2026-11-25 - user: "Aprovo"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: `.specs/LESSONS.md` (L-001 display rules in pure shared functions; main routing rules in shared functions). Samples: `tests/worktrees.test.ts` (real git in temp dirs), `tests/attention.test.ts`, `vitest.config.mts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/*.ts`) | unit | All branches; 1:1 to spec ACs; every listed edge case | `tests/*.test.ts` | `npx vitest run` |
| Git facts (`src/main/services/git.ts`) | integration (real git in a temp repo) | Each fact and the remove + branch -d path, incl. refusal | `tests/worktrees.test.ts` | `npx vitest run` |
| Cleanup orchestration (`src/main/services/cleanup.ts`) | unit with fakes | Every AC the service owns | `tests/cleanup-service.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| React components (`src/renderer/**`) | none | build gate + walk | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Rules and services

```
T1 → T2 → T3 → T4 → T5
```

### Phase 2: Renderer

```
T6 → T7 → T8 → T9
```

---

## Task Breakdown

### T1: Cleanup rules

**What**: Pure `clampCleanupDays`, `isOld(lastAt, now, days)`, `worktreeActivity`, `worktreeVerdict` (remove or skip reason), `chatsToTrash`, `isUnsavedWork(reason)`, `skippedNotice` (title/body), `chatTarget` (latest chat or the worktree).
**Where**: `src/shared/cleanup.ts`
**Depends on**: None
**Reuses**: `Pending` / `pendingOf` from `src/shared/attention.ts`
**Requirement**: CLEAN-02, CLEAN-03, CLEAN-04, CLEAN-05

**Done when**:

- [x] Each rule returns the outcome its AC names
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: cleanupDays preference

**What**: `cleanupDays: number` in `Preferences`, default 7, clamped in `withDefaults`.
**Where**: `src/shared/preferences.ts`
**Depends on**: T1
**Reuses**: `clampCleanupDays`
**Requirement**: CLEAN-05

**Done when**:

- [x] Old profiles get 7; bad values clamp
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Git facts for cleanup

**What**: `WorktreeService` methods: `mainBranch(projectId)`, `isMerged(projectId, branch)`, `lastGitActivity(wtPath)` (tip commit time, HEAD reflog mtime), `removeWithBranch(wtPath, branch)` (`worktree remove` without force, then `branch -d`, refusal kept).
**Where**: `src/main/services/git.ts`
**Depends on**: T2
**Reuses**: `git()`, `status()`, `list()`
**Requirement**: CLEAN-03

**Done when**:

- [x] Facts and removal checked against a real temp repo
- [x] Gate check passes: `npm test`

**Tests**: integration
**Gate**: full

---

### T4: Cleanup service

**What**: `CleanupService.preview(days)` and `run(days)` over all projects with injected deps (projects, worktree facts, session queries, open terminals, pending sessions, trash, now). `run` recomputes, removes, trashes and returns `{ trashedChats, removed, skipped[] }`.
**Where**: `src/main/services/cleanup.ts`
**Depends on**: T3
**Reuses**: T1 rules
**Requirement**: CLEAN-01, CLEAN-02, CLEAN-03

**Done when**:

- [x] Preview and run match the ACs with fakes
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T5: IPC wiring

**What**: `cleanup:preview(days, pending, tabs)` and `cleanup:run(days, pending, tabs)` handlers; deps wired to `worktrees`, `queries`, `ptys`, `trashSessions`; `worktrees:changed` sent for removed paths.
**Where**: `src/main/index.ts`
**Depends on**: T4
**Reuses**: `trashSessions`, `send`
**Requirement**: CLEAN-01, CLEAN-02, CLEAN-03

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T6: Cleanup dialog

**What**: Confirmation dialog (days field, live preview, "Limpar") and result modal (counts, skipped list with "Abrir chat").
**Where**: `src/renderer/src/features/cleanup/CleanupDialog.tsx`
**Depends on**: None (Phase 1)
**Reuses**: dialog styles of `RemoveDialog`, `savePrefs`
**Requirement**: CLEAN-01, CLEAN-04

**Done when**:

- [x] Walk: preview, change days, clean, result modal
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T7: Header button

**What**: `Trash` IconButton "Limpar conversas e worktrees antigas" after the inspector toggle, opening the dialog.
**Where**: `src/renderer/src/features/worktree/WorktreeView.tsx`
**Depends on**: T6
**Reuses**: `IconButton`
**Requirement**: CLEAN-01

**Done when**:

- [x] Walk: button visible on main and non-main worktrees, opens the dialog
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T8: Notifications for skipped work

**What**: After a run, push one attention item (center + toast) per unsaved-work skip; "Abrir chat" opens `chatTarget` (latest chat, or the worktree when it has none).
**Where**: `src/renderer/src/features/notifications/useAttention.ts`
**Depends on**: T7
**Reuses**: `pushAttention`, `openChat`, `skippedNotice`, `chatTarget`
**Requirement**: CLEAN-04

**Done when**:

- [x] Walk: notification "Abrir chat" opens the chat; without chat opens the worktree
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T9: Preferências field

**What**: Number field "Limpar conversas e worktrees paradas há mais de" in "dias".
**Where**: `src/renderer/src/features/settings/PreferencesView.tsx`
**Depends on**: T8
**Reuses**: `NumberField`, `savePrefs`
**Requirement**: CLEAN-05

**Done when**:

- [x] Walk: set 30, the dialog opens with 30
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Header shows "Limpar conversas e worktrees antigas" with a trash icon after the inspector toggle (CLEAN-01, AC 1)
Proof: walk - open a worktree: the trash button sits right of the panel toggle, on main and non-main worktrees

**C2** - The button opens the dialog with "Mais de X dias" = cleanupDays (CLEAN-01, AC 2)
Proof: walk - cleanupDays 7: the dialog field shows 7

**C3** - The dialog lists worktrees to remove, worktrees kept with reason and "{N} conversa(s) vão para a Lixeira" (CLEAN-01, AC 3)
Proof: walk - scratch repo with an old merged worktree and an old dirty one: both listed, the dirty one with "Alterações sem commit"

**C4** - Changing days reruns the preview and saves cleanupDays (CLEAN-01, AC 4)
Proof: walk - change 7 to 30: lists shrink; Preferências shows 30

**C5** - "Limpar" cleans what the preview showed, recomputed at run time (CLEAN-01, AC 5)
Proof: `npx vitest run tests/cleanup-service.test.ts -t "run recomputes and cleans the preview"`

**C6** - Nothing to clean disables "Limpar" (CLEAN-01, AC 6)
Proof: `npx vitest run tests/cleanup.test.ts -t "nothing to clean"`

**C7** - Days outside 1–3650 show the message and disable "Limpar" (CLEAN-01, AC 7)
Proof: `npx vitest run tests/cleanup.test.ts -t "days field validation"`

**C8** - Chats of all projects older than now − X days are selected (CLEAN-02, AC 1)
Proof: `npx vitest run tests/cleanup.test.ts -t "old chats are selected"`

**C9** - Pinned chats are spared (CLEAN-02, AC 2)
Proof: `npx vitest run tests/cleanup.test.ts -t "spares pinned chats"`

**C10** - Chats with an open tab are spared (CLEAN-02, AC 3)
Proof: `npx vitest run tests/cleanup.test.ts -t "spares chats with an open tab"`

**C36** - A chat whose tab the window still shows is spared even after its Claude process exited: the renderer sends every tab's session id with the preview and the run, and main joins them with its live terminals (CLEAN-02, AC 3)
Proof: `npx vitest run tests/cleanup.test.ts -t "open tab sessions sent to the cleanup"`
Proof: `npx vitest run tests/cleanup-service.test.ts -t "spares chats whose tab outlived its claude process"`

**C11** - Waiting and unread chats are spared (CLEAN-02, AC 4)
Proof: `npx vitest run tests/cleanup.test.ts -t "spares waiting and unread chats"`

**C12** - Chats inside a skipped worktree are spared (CLEAN-02, AC 5)
Proof: `npx vitest run tests/cleanup.test.ts -t "spares chats of skipped worktrees"`

**C13** - Run trashes the selected chats (CLEAN-02, AC 6)
Proof: `npx vitest run tests/cleanup-service.test.ts -t "run trashes the selected chats"`

**C14** - Non-main worktrees of all projects older than now − X days are selected (CLEAN-03, AC 1)
Proof: `npx vitest run tests/cleanup.test.ts -t "worktree activity and age"`

**C15** - A merged, clean, idle, unlocked worktree with a branch is removed without --force (CLEAN-03, AC 2)
Proof: `npx vitest run tests/worktrees.test.ts -t "removes a merged worktree and its branch"`

**C16** - Its branch is deleted with -d; a refusal keeps it (CLEAN-03, AC 3)
Proof: `npx vitest run tests/worktrees.test.ts -t "keeps a branch git refuses to delete"`

**C17** - Changes keep the worktree with "Alterações sem commit" (CLEAN-03, AC 4)
Proof: `npx vitest run tests/cleanup.test.ts -t "dirty worktree is kept"`

**C18** - A tip outside the main branch keeps it with "Commits fora da main" (CLEAN-03, AC 5)
Proof: `npx vitest run tests/worktrees.test.ts -t "tells merged from unmerged branches"`

**C19** - Open terminal, locked or detached keep it with "Terminal aberto", "Travada" or "Sem branch" (CLEAN-03, AC 6)
Proof: `npx vitest run tests/cleanup.test.ts -t "busy locked and detached worktrees are kept"`

**C20** - A failed `git worktree remove` keeps it with "Alterações sem commit" and goes on (CLEAN-03, AC 7)
Proof: `npx vitest run tests/cleanup-service.test.ts -t "failed removal is reported and the rest goes on"`

**C21** - The main worktree is never removed (CLEAN-03, AC 8)
Proof: `npx vitest run tests/cleanup.test.ts -t "main worktree is never removed"`

**C34** - A worktree with another known root inside it (any project's worktree or repo) is kept with "Contém outra worktree", and the inner worktree's files survive (CLEAN-03, AC 9)
Proof: `npx vitest run tests/cleanup.test.ts -t "worktree containing another worktree is kept"`
Proof: `npx vitest run tests/cleanup-service.test.ts -t "preview keeps a worktree with another known root inside it"`
Proof: `npx vitest run tests/worktrees.test.ts -t "cleanup keeps a worktree that holds another worktree"`

**C35** - A worktree on the project's main branch is kept with "Branch principal", and `removeWithBranch` never deletes the main branch (CLEAN-03, AC 10)
Proof: `npx vitest run tests/cleanup.test.ts -t "worktree on the main branch is kept"`
Proof: `npx vitest run tests/worktrees.test.ts -t "cleanup keeps the worktree on the main branch"`

**C22** - After the run a modal lists each kept worktree with project, branch and reason (CLEAN-04, AC 1)
Proof: walk - clean with an old dirty worktree: the result modal lists it with its project, branch and "Alterações sem commit"

**C23** - The modal shows trashed chats and removed worktrees counts (CLEAN-04, AC 2)
Proof: walk - the result modal shows "N conversa(s) na Lixeira" and "M worktree(s) removida(s)"

**C24** - Unsaved-work skips create a center item and toast "{worktree}: trabalho não salvo" (CLEAN-04, AC 3)
Proof: `npx vitest run tests/cleanup.test.ts -t "unsaved work notice"`

**C25** - "Abrir chat" opens the worktree's latest chat (CLEAN-04, AC 4)
Proof: `npx vitest run tests/cleanup.test.ts -t "open target is the latest chat"`

**C26** - Without a chat, "Abrir chat" opens the worktree (CLEAN-04, AC 5)
Proof: `npx vitest run tests/cleanup.test.ts -t "open target without chat is the worktree"`

**C33** - A cleanup notice shows no "Aguardando você" chip (CLEAN-04, AC 6)
Proof: `npx vitest run tests/cleanup.test.ts -t "cleanup notice has no waiting chip"`

**C27** - Preferências has the days field, default 7 (CLEAN-05, AC 1)
Proof: `npx vitest run tests/cleanup.test.ts -t "cleanup days default"`

**C28** - Stored days out of range or not a number clamp, round or fall back to 7 (CLEAN-05, AC 2)
Proof: `npx vitest run tests/cleanup.test.ts -t "cleanup days clamp"`

**C29** - Activity exactly at now − X days is not selected (edge cases)
Proof: `npx vitest run tests/cleanup.test.ts -t "boundary is not old"`

**C30** - No main branch keeps the project's worktrees with "Commits fora da main" (edge cases)
Proof: `npx vitest run tests/worktrees.test.ts -t "no main branch means nothing is merged"`

**C31** - A failed transcript trash does not stop the rest (edge cases)
Proof: `npx vitest run tests/cleanup-service.test.ts -t "a failed trash goes on"`

**C32** - A worktree whose folder is gone is removed through git (edge cases)
Proof: `npx vitest run tests/worktrees.test.ts -t "removes a worktree whose folder is gone"`

**C37** - A worktree whose git status or merge check cannot be read is kept with "Alterações sem commit", and `removeWithBranch` is never called for it (edge cases)
Proof: `npx vitest run tests/cleanup-service.test.ts -t "fail-safe"`

**C38** - With a chosen principal branch, merges are measured against it; both it and the detected default are kept and never deleted (CLEAN-03 AC11)
Proof: `npx vitest run tests/worktrees.test.ts -t "cleanup measures against the chosen principal"`

---

## Handoff

**Settled mid-build:** none
**Dispatched:** batch worker 1 (Phase 1, T1-T5) from `219e8de` - returned at `59e775c`; batch worker 2 (Phase 2, T6-T9) from `59e775c` - returned at `a36fcb1`; Verifier over `bec6cb5..HEAD` after `docs(old-cleanup): record proofs`
**Walked:** 2026-11-25, built app (`npm run build`), scratch profile (`IAIDE_USER_DATA`), scratch `CLAUDE_CONFIG_DIR` (so no real transcript is indexed or trashed), driver `scratchpad/cleanup-walk/driver.js`, setup `scratchpad/cleanup-walk/setup.sh`. Data: repo `repo` (main) with worktrees wt-a (merged, clean), wt-b (dirty, one chat), wt-c (one unmerged commit), all dated 2000-01-01; wt-d merged with HEAD reflog 20 days old. Reach: add the repo as a project, open any of its worktrees, click the trash at the far right of the header.
- P1 Botão e confirmação: the trash sits right of the panel toggle on main and on wt-a (C1). It opens with "Mais de 7 dias" (C2), "0 conversa(s) vão para a Lixeira", wt-a and wt-d to go, wt-b "Alterações sem commit" and wt-c "Commits fora da main" kept (C3). "0" shows the days error and disables "Limpar". At 30 the wt-d row leaves and Preferências shows 30 (C4).
- P1 Aviso do que ficou: run at 3650 days (guard: UI and main preview show 0 chats, every path under the scratch dir). The result shows "0 conversa(s) na Lixeira" and "1 worktree(s) removida(s)" (C23). wt-d is not old at 3650 because of its 20-day reflog. The kept list shows wt-b and wt-c with project "repo", branch and reason (C22). wt-a's folder and branch are gone, and wt-b's chat stays. Two toasts and two center items "wt-b/wt-c: trabalho não salvo". The wt-b toast's "Abrir chat" resumes its chat in wt-b. The wt-c "Abrir chat", from the modal and from the center, opens the wt-c worktree. The Preferências "Testar" toast has no button.
- P1 Preferência: section "Limpeza", typed 3650; the dialog then opens with 3650.
