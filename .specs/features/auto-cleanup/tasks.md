# Auto Cleanup Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline - main runs `CleanupService.run` once after the first transcript backfill; summary goes through the held `cleanup` attention items
**Status**: Done
**Approved**: 2026-11-27 - user: "Toda vez que eu abrir o app, a primeira vez, verifica os chats velhos para você sair limpando" (pedido direto com escopo escolhido)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/pomodoro-service.test.ts`, `tests/cleanup.test.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared rules (`src/shared/*.ts`) | unit | 1:1 to spec ACs | `tests/*.test.ts` | `npx vitest run` |
| Main services with injected deps (`src/main/services/*.ts`) | unit | Every AC the service owns | `tests/*.test.ts` | `npx vitest run` |
| Wiring (`src/main/index.ts`) and React (`src/renderer/**`) | none | build gate + walk | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Rule, service, wiring, preference

```
T1 → T2 → T3 → T4
```

---

## Task Breakdown

### T1: Auto-cleanup preference and summary

**What**: `autoCleanup` preference (default on, non-boolean → on) and `autoCleanupSummary(result, days, at)` building the center item or null.
**Where**: `src/shared/cleanup.ts`
**Depends on**: None
**Reuses**: `CleanupResult`, `isUnsavedWork`, `withDefaults`
**Requirement**: AUTO-01

**Done when**:

- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Startup cleanup service

**What**: `StartupCleanup` running the cleanup at most once per launch, only when enabled, pushing the summary, logging failures.
**Where**: `src/main/services/startupCleanup.ts`
**Depends on**: T1
**Reuses**: `CleanupService.run` signature
**Requirement**: AUTO-01

**Done when**:

- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Run it after the first backfill

**What**: Main runs `StartupCleanup` after `watcher.start()` resolves, in the sweep queue, with the same `worktrees:changed`/`index:changed` events as the manual run.
**Where**: `src/main/index.ts`
**Depends on**: T2
**Reuses**: `cleanup:run` handler body, `cleanupItems`, `pendingSessions`
**Requirement**: AUTO-01

**Done when**:

- [x] Walk: relaunch with an old chat; it is gone and the center has "Limpeza automática"
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T4: Preference toggle

**What**: "Limpar automaticamente ao abrir o app" toggle in Preferências › Limpeza.
**Where**: `src/renderer/src/features/settings/PreferencesView.tsx`
**Depends on**: T3
**Reuses**: `Toggle`, `savePrefs`
**Requirement**: AUTO-01

**Done when**:

- [x] Walk: toggle off, relaunch with an old chat, it stays
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - After the first backfill, with autoCleanup on, the cleanup runs with cleanupDays, no tabs and the known pending chats (AUTO-01, AC 1)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "runs once with the configured days"`

**C2** - It does not run again in the same launch (AUTO-01, AC 2)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "only once per launch"`

**C3** - With autoCleanup off nothing is cleaned (AUTO-01, AC 3)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "off does nothing"`

**C4** - autoCleanup defaults on; a non-boolean stored value reads as on (AUTO-01, AC 4)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "defaults on"`

**C5** - A run that removed something yields "Limpeza automática" with chats, worktrees and days (AUTO-01, AC 5)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "summary counts"`

**C6** - Kept worktrees with unsaved work are counted in the text (AUTO-01, AC 6)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "summary counts kept work"`

**C7** - Nothing removed → no center item (AUTO-01, AC 7)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "nothing removed"`

**C8** - The Preferences toggle saves autoCleanup (AUTO-01, AC 8)
Proof: walk - Preferências › Limpeza › uncheck "Limpar automaticamente ao abrir o app"; relaunch with an old chat, it stays

**C9** - A failing cleanup is logged and makes no item (edge case)
Proof: `npx vitest run tests/startup-cleanup.test.ts -t "failure is logged"`

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at `28de8a1` (feature commits `6aacba7..28de8a1`) - returned FAIL, 1 finding
**Walked:** 2026-11-27, built worktree app (`npm run build`) launched with `env -u ELECTRON_RENDERER_URL` (this session runs inside the dev app, whose env points windows at the main checkout's dev server), `CLAUDE_CONFIG_DIR` = scratch transcripts, `IAIDE_USER_DATA` = scratch profile, a scratch git repo as the project. Transcripts `old*` dated 2026-10-20 (38 days), `new1` dated today; `cleanupDays` 7. Launch 1 registers the project (no projects yet when its cleanup runs). Launch 2: `old1` gone, `new1` stays, center item "Limpeza automática: 1 conversa para a Lixeira (paradas há mais de 7 dias)." Preferências › Limpeza › "Limpar automaticamente ao abrir o app" unchecked → next launch keeps `old3`, no center item; checked again → next launch removes `old3` and `old4` with "Limpeza automática: 2 conversas para a Lixeira (paradas há mais de 7 dias)."; reloading the window adds no new item.
