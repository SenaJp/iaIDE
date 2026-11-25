# Merged Worktree Cleanup Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline below (one rule module, one service method, one attention kind, wiring)
**Status**: Approved
**Approved**: 2026-11-25 - user: "Sim"
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

Design notes:
- `src/shared/worktreeCleanup.ts` (pure): `cleanupVerdict(facts, now) → 'remove' | <reason>` over `{isMain, locked, branch, ownCommits, merged, dirty, busy, lastActivityMs}`; `defaultBranchFrom(originHead, hasMain, hasMaster)`; `cleanupMessage(branch, principal)`; `IDLE_MS = 3_600_000`, `SWEEP_EVERY_MS = 900_000`.
- `WorktreeService.sweepMerged(busy, now)` gathers the facts with git (`reflog show refs/heads/<b>` count, `merge-base --is-ancestor`, `status`, `rev-parse --git-path logs/HEAD` mtime + `log -1 --format=%ct`), asks `cleanupVerdict`, then `worktree remove` (no `--force`) and `branch -d`; prunable entries go through `worktree prune`. Returns `{projectId, path, branch, principal}[]`.
- `AttentionKind` gains `'cleanup'`: `routeAttention('cleanup')` → center only (still gated by `n.center`); `readInboxItem(list, id)` marks one item read.

---

## Test Coverage Matrix

> Guidelines found: none - strong defaults applied. Samples: `tests/worktrees.test.ts` (real temp git repo), `tests/attention.test.ts`. Lesson L-001 applied: the removal rule and the routing live in `src/shared`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/worktreeCleanup.ts`, `src/shared/attention.ts`) | unit | Every AC branch, both sides of the 1 h bound | `tests/worktree-cleanup.test.ts`, `tests/attention.test.ts` | `npx vitest run` |
| Git service (`src/main/services/git.ts`) | unit against real temp repos | Happy path + each keep reason that git decides (merged, own commits, dirty, branch -d refusal, prunable) | `tests/worktree-cleanup-service.test.ts` | `npx vitest run` |
| Wiring (`src/main/index.ts`) and React | none | build gate + walk | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test && npm run build` |

---

## Execution Plan

### Phase 1: Rules, service, wiring

```
T1 → T2 → T3 → T4 → T5
```

---

## Task Breakdown

### T1: Cleanup rule

**What**: `cleanupVerdict`, `defaultBranchFrom`, `cleanupMessage`, `IDLE_MS`, `SWEEP_EVERY_MS`.
**Where**: `src/shared/worktreeCleanup.ts`
**Depends on**: None
**Reuses**: none
**Requirement**: MWC-01, MWC-02

**Done when**:

- [x] `tests/worktree-cleanup.test.ts` covers every keep reason and the 1 h boundary
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: sweepMerged

**What**: `WorktreeService.sweepMerged(busy, now)` gathering facts with git, removing without `--force`, `branch -d`, prune of missing folders.
**Where**: `src/main/services/git.ts` (modify)
**Depends on**: T1
**Reuses**: `list`, `status`, `git`
**Requirement**: MWC-01, MWC-03

**Done when**:

- [x] `tests/worktree-cleanup-service.test.ts` drives real temp repos with linked worktrees
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Cleanup attention kind

**What**: `AttentionKind` `'cleanup'`, center-only routing, `readInboxItem`.
**Where**: `src/shared/attention.ts` (modify)
**Depends on**: T2
**Reuses**: `routeAttention`, `pushInbox`
**Requirement**: MWC-02

**Done when**:

- [x] `tests/attention.test.ts` gains the cleanup routing and read cases
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T4: Wiring

**What**: `sweepWorktrees` also runs `sweepMerged`; `setInterval(SWEEP_EVERY_MS)`; send `worktrees:changed` and one `attention:event` of kind `cleanup` per removal.
**Where**: `src/main/index.ts` (modify)
**Depends on**: T3
**Reuses**: `sweeping` queue, `send`
**Requirement**: MWC-01, MWC-02

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

### T5: Center item for cleanup

**What**: Inbox item of kind `cleanup` shows its own icon and marks only itself read on click, opening no chat; toasts never show it.
**Where**: `src/renderer/src/features/notifications/NotificationCenter.tsx` (modify)
**Depends on**: T4
**Reuses**: `InboxItem`, store `readInboxItem`
**Requirement**: MWC-02

**Done when**:

- [x] Walk: Independent Tests of both stories pass in the built app
- [x] Gate check passes: `npm run typecheck && npm test && npm run build`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - All conditions met → `remove` (MWC-01, AC 1)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "removes a merged idle clean worktree"`

**C2** - Removal also deletes the branch with `git branch -d` (MWC-01, AC 2)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "removes folder and branch"`

**C3** - A branch `-d` refuses stays, and the sweep goes on (MWC-01, AC 3)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps a branch git refuses to delete"`

**C4** - Uncommitted changes keep the worktree (MWC-01, AC 4)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "keeps a dirty worktree"`

**C5** - A tip not contained in the principal branch keeps it (MWC-01, AC 5)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps an unmerged branch"`

**C6** - A branch with only its creation in the reflog keeps it (MWC-01, AC 6)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps a branch with no own commit"`

**C7** - Activity under 1 h keeps it; exactly 1 h removes (MWC-01, AC 7)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "one hour boundary"`

**C8** - An open iaIDE terminal keeps it (MWC-01, AC 8)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "keeps a busy worktree"`

**C9** - Main, locked and detached worktrees are kept (MWC-01, AC 9)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "keeps main locked and detached"`

**C10** - No origin/HEAD, main or master → nothing removed (MWC-01, AC 10)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "no principal branch removes nothing"`

**C11** - Sweep runs at start, on terminal close and every 15 min (MWC-01, AC 11)
Proof: walk - log da varredura no main ao abrir, ao fechar um terminal e após o intervalo (encurtado no walk)

**C12** - The sidebar drops a removed worktree without reload (MWC-01, AC 12)
Proof: walk - worktree mergeada e envelhecida some da barra lateral depois da varredura

**C13** - One center item per removal with "Worktree <branch> removida (já estava na <principal>)" (MWC-02, AC 1)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "cleanup message"`

**C14** - Cleanup items get no toast, desktop, bounce or sound (MWC-02, AC 2)
Proof: `npx vitest run tests/attention.test.ts -t "cleanup goes only to the center"`

**C15** - Clicking a cleanup item marks only it read and opens no chat (MWC-02, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "readInboxItem marks one item"`

**C16** - With the center off, no cleanup item is kept (MWC-02, AC 4)
Proof: `npx vitest run tests/attention.test.ts -t "cleanup respects the center preference"`

**C17** - A failed `worktree remove` keeps the branch and creates no item (MWC-03)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "failed remove keeps the branch"`

**C18** - A missing folder is pruned without touching the branch (MWC-03)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "prunes a missing folder"`

**C19** - The default branch comes from origin/HEAD, then main, then master (MWC-01)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "default branch order"`

**C20** - Untracked files hidden by `status.showUntrackedFiles=no` still keep the worktree (MWC-04, AC 1)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps an untracked file hidden by showUntrackedFiles=no"`

**C21** - Own commits dropped with `reset --hard main` keep the worktree (MWC-04, AC 2)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "reset to main after own commits keeps it"`

**C22** - A branch that only fast-forwarded to main has no own commit and is kept (MWC-04, AC 3)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "a fast-forward of main is not an own commit"`

**C23** - An old merged branch checked out again in a new worktree, with nothing committed there, is kept (MWC-04, AC 3)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "a merged branch checked out again in a new worktree is kept"`

**C24** - Last commit 2 h old but merged 1 min ago keeps it; merged 2 h ago removes it (MWC-04, AC 4)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "idle time counts from the merge into main"`

**C25** - Cleanup items made before the window loads (start sweep, closed window) reach the center once it loads (MWC-04, AC 5)
Proof: `npx vitest run tests/worktree-cleanup-held.test.ts -t "items made before the window loads reach it once it does"`

**C26** - The click on a cleanup item, read or unread, only marks it read; an attention item opens its chat (MWC-02, AC 3)
Proof: `npx vitest run tests/attention.test.ts -t "inboxClick reads a cleanup item and opens the chat of an attention item"`

**C27** - `IAIDE_SWEEP_MS` missing or invalid gives 15 min; positive below 1000 gives 1000 ms (MWC-04, AC 6, AC 7)
Proof: `npx vitest run tests/worktree-cleanup.test.ts -t "IAIDE_SWEEP_MS parsing"`

**C28** - A tip outside the principal branch keeps the worktree even when the reflogs no longer hold it (MWC-01, AC 5)
Proof: `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps an unmerged tip the reflogs no longer hold"`

---

## Handoff

**Settled mid-build:** none
**Dispatched:** none (5 tasks, one batch: executed inline); Verifier at `HEAD` after `docs(worktree-cleanup): record proofs and verifier dispatch` (diff `904b107..HEAD`); no screens sub-agent (no capture)
**Walked:** 2026-11-25, built app (`electron-vite preview` from the worktree) with `IAIDE_USER_DATA=<scratch>/profile`, an `IAIDE_DRIVER` script (`scratchpad/wclean2/driver.js`, `launch.sh`), and the dev-server env (`ELECTRON_RENDERER_URL` etc.) unset - an earlier run inherited `ELECTRON_RENDERER_URL=localhost:5174` from the main checkout's `npm run dev` and loaded main's renderer, so it was discarded. Data: scratch repo `demo` registered as a project; merged-and-idle worktrees made with `git worktree add -b feat/<n>`, one empty commit dated 2 h ago, `merge --ff-only` into main, and the worktree's `logs/HEAD` touched to 2 h ago; `feat/fresh` (no own commit) and `feat/dirty` (merged + untracked file) as keepers. Start sweep (C11): `wt1`, created before launch, gone with its branch at startup; fresh/dirty kept. Terminal close (C11): shell pty spawned in `demo` and killed → `wt2` folder and branch gone. Timer (C11, `IAIDE_SWEEP_MS=6000`): `wt6` created mid-run; sidebar store and DOM listed `feat/wt6` before, not after the timer, no app reload (C12, shots 19/19b). Bell (MWC-02): one unread item "demo · Worktree feat/wt6 removida (já estava na main)" with a neutral folder icon, 0 toasts, no sound call; clicking it marked it read and the view stayed on overview, no pty spawned, no renderer error (shots 20/21). Shots in `scratchpad/wclean2/shots`. Round 2 walk after the fix pass (2026-11-25, same setup, `scratchpad/wclean3`; merges also dated 2 h ago since idle time now counts from the merge): start sweep removed `wt1` and its branch and the bell held its item until the window loaded (`["cleanup","Worktree feat/wt1 removida (já estava na main)",false]`, MWC-04); terminal close removed `wt2`; timer removed `wt6`, which the sidebar listed before and not after; fresh/dirty kept; clicking the item read it, no chat opened, no pty spawned.
