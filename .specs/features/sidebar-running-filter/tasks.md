# Sidebar Running Filter Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - filter rules as pure functions in `src/shared/chats.ts` (L-001); flag in `Preferences` saved like `showInspector`; `Sidebar.tsx` / `ChatList.tsx` only read the flag and call the rules
**Status**: Done
**Approved**: 2026-11-25 - user: "approved your plan" (ExitPlanMode, T1-T3)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Samples: `tests/chat-cards.test.ts`, `tests/backgrounds.test.ts`, `vitest.config.mts`. Confirmed lesson L-001 applied: every visibility rule and the button label live in `src/shared/chats.ts` with unit tests.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared chat rules (`src/shared/chats.ts`) | unit | RF-01 label, RF-02 to RF-05, RF-08, every edge case, both sides of each rule | `tests/chat-cards.test.ts` | `npx vitest run` |
| Preferences defaults (`src/shared/preferences.ts`) | unit | RF-07 default and backfill | `tests/chat-cards.test.ts` | `npx vitest run` |
| React components (`src/renderer/**/*.tsx`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Build | After type changes or components | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Rules, preference and sidebar

```
T1 → T2 → T3
```

---

## Task Breakdown

### T1: Running-filter rules

**What**: `inFlight(live, seenAt)`, `pathInFlight(live, seen, paths)`, `runningFilterLabel(on)`; `chatEntries` takes `runningOnly` + `path` and, when on, keeps only in-flight chats and adds in-flight live sessions of the worktree missing from the query as "Conversa em andamento".
**Where**: `src/shared/chats.ts`, `src/shared/attention.ts` (export `inside`)
**Depends on**: None
**Reuses**: `pendingOf`, `inside`, `sortChats` in `src/shared/attention.ts`
**Requirement**: RF-01, RF-02, RF-03, RF-04, RF-05, RF-08

**Done when**:

- [x] `tests/chat-cards.test.ts` covers each RF rule and edge case
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T2: Persist the filter flag

**What**: `Preferences.sidebarRunningOnly: boolean`, `false` in `DEFAULT_PREFERENCES`.
**Where**: `src/shared/types.ts`, `src/shared/preferences.ts`
**Depends on**: T1
**Reuses**: `withDefaults` backfill
**Requirement**: RF-07

**Done when**:

- [x] `tests/chat-cards.test.ts` covers default and backfill of an old preferences object
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: unit
**Gate**: build

---

### T3: Eye button and filtered sidebar

**What**: Eye `IconButton` before "Adicionar projeto" toggling the preference through `savePrefs`; `ProjectGroup` and `Strip` return null when the filter is on and `pathInFlight` is false; "Nenhum chat em execução" when nothing is in flight; `ChatList` passes `runningOnly` and `path` to `chatEntries`.
**Where**: `src/renderer/src/features/sidebar/Sidebar.tsx`, `src/renderer/src/features/sidebar/ChatList.tsx`
**Depends on**: T2
**Reuses**: `IconButton`, `savePrefs` (`features/settings/PreferencesView.tsx`), toggle of `WorktreeView.tsx`
**Requirement**: RF-01, RF-05, RF-06, RF-07

**Done when**:

- [x] Build gate passes and the walk shows the filtered sidebar
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Button label reads "Mostrar só chats em execução" when off and "Mostrar todos os chats" when on (RF-01, AC 1)
Proof: `npx vitest run tests/chat-cards.test.ts -t "running filter label"`

**C2** - running, waiting and unseen Stop count as in flight; seen idle, exited and no status do not (RF-02, AC 2)
Proof: `npx vitest run tests/chat-cards.test.ts -t "in flight states"`

**C3** - With the filter on only in-flight chats are listed, pinned and open-but-idle ones dropped, in the usual order, also outside the viewed worktree (RF-03, AC 3)
Proof: `npx vitest run tests/chat-cards.test.ts -t "running only keeps in flight chats"`

**C4** - With the filter on an in-flight live session of the worktree missing from the query is listed once as "Conversa em andamento"; one in another path is not (RF-04, AC 4)
Proof: `npx vitest run tests/chat-cards.test.ts -t "running only adds live chats missing from the query"`

**C5** - `pathInFlight` is true for a chat in flight in the path or a subfolder, false for another path or only idle chats (RF-05, AC 5)
Proof: `npx vitest run tests/chat-cards.test.ts -t "path in flight"`

**C6** - With the filter on and nothing in flight the sidebar shows "Nenhum chat em execução" (RF-06, AC 6)
Proof: `walk - filter on with no chat in flight shows "Nenhum chat em execução"`

**C7** - Default and old stored preferences give `sidebarRunningOnly: false`; a stored `true` is kept; a click flips the flag both ways and keeps the rest (RF-07, AC 7)
Proof: `npx vitest run tests/chat-cards.test.ts -t "running filter preference"`

**C8** - Filter off or omitted lists the same chats as before (RF-08, AC 8)
Proof: `npx vitest run tests/chat-cards.test.ts -t "running filter off keeps the usual list"`

**C9** - Clicking the eye hides projects and worktrees without chats in flight, the eye shows pressed, and the state survives a restart (RF-01, RF-05, RF-07)
Proof: `walk - toggle the eye with one running chat, restart, toggle back`

**C10** - Filter off hides nothing; filter on hides a project or worktree with no chat in flight in its paths, and everything when there are no paths (RF-05, RF-06, AC 5-6)
Proof: `npx vitest run tests/chat-cards.test.ts -t "filter hides groups without chats in flight"`

**C11** - With the filter on, the chat of the tab on screen stays listed after it is seen; without a tab on screen nothing idle is kept (RF-09, AC 9)
Proof: `npx vitest run tests/chat-cards.test.ts -t "tab on screen stays listed"`

**C12** - With the filter on, the worktree on screen and its project stay listed and the empty message is not shown (RF-09, AC 9)
Proof: `npx vitest run tests/chat-cards.test.ts -t "worktree on screen stays listed"`

**C13** - A chat in a worktree nested inside the repo is listed only under that worktree and does not keep the main worktree visible (RF-10, AC 10)
Proof: `npx vitest run tests/chat-cards.test.ts -t "nested worktree owns its chats"`

---

## Handoff

**Dispatched:** Verifier (validate.md) at `3932ac4`
**Walked:** 2026-11-25, dev app from this worktree (`electron-vite dev --remoteDebuggingPort 9333`) with `IAIDE_USER_DATA=/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/c1f71933-9ce4-44a0-96f9-60a85fb78d39/scratchpad/iaide-data`, driven over CDP by `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/c1f71933-9ce4-44a0-96f9-60a85fb78d39/scratchpad/walk/cdp.mjs`. Projects alpha and beta added from scratch repos in `/private/tmp/claude-501/-Users-joaopedrogomes-sites-iaIDE/c1f71933-9ce4-44a0-96f9-60a85fb78d39/scratchpad/repos`. Hook events POSTed to the bridge URL from `hook-settings.json`: `s-run` PreToolUse Bash in alpha, `s-gone` SessionEnd in beta. Eye off: alpha and beta listed (`walk/off.png`, eye before the folder button). Click eye: aria-pressed true, label "Mostrar todos os chats", beta gone, alpha shows one card "Conversa em andamento · Rodando · Bash" (`walk/on.png`). `s-run` SessionEnd → "Nenhum chat em execução" (`walk/empty.png`). `preferences:get` → `sidebarRunningOnly: true`; app killed and relaunched on the same profile → eye still pressed, empty text shown. Click eye → pressed false, alpha and beta back. Round 2 at `9c5f1f9` (RF-09), same profile, nothing in flight: open alpha's main worktree, click eye → alpha listed, beta hidden, no empty message (`walk/focus.png`); click "Visão geral" → alpha hidden, "Nenhum chat em execução" shown; eye off.
