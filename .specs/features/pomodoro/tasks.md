# Pomodoro Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline in `~/.claude/plans/quero-que-tenha-a-eager-rain.md` (Feature 1)
**Status**: Done
**Approved**: 2026-11-03 - user: "User has approved your plan." (plan-mode approval; the plan lists these tasks)
**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec. Guidelines found: none - strong defaults applied. Samples: `tests/pricing.test.ts`, `tests/worktrees.test.ts`, `vitest.config.mts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Shared domain logic (`src/shared/*.ts`) | unit | All branches; 1:1 to spec ACs; every listed edge case | `tests/*.test.ts` | `npx vitest run` |
| Main services with injected deps (`src/main/services/*.ts`) | unit | Every AC the service owns, fake timers for time | `tests/*.test.ts` | `npx vitest run` |
| IPC wiring (`src/main/index.ts`, `src/shared/types.ts`) | none | build gate only | - | `npm run typecheck` |
| React components (`src/renderer/**`) | none | build gate + walk (repo has no DOM test setup) | - | `npm run typecheck` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After tasks with unit tests only | `npm test` |
| Full | After tasks with e2e/integration tests | `npm test` |
| Build | After phase completion or no-test tasks | `npm run typecheck && npm test` |

---

## Execution Plan

### Phase 1: Domain, wiring and UI

```
T1 → T2 → T3 → T4 → T5 → T6
```

---

## Task Breakdown

### T1: Pomodoro state machine

**What**: Pure reducer `applyCommand`/`elapse`, `remainingMs`, `nextPhase`, `clampSettings`, `pomodoroView` (label + `mm:ss`).
**Where**: `src/shared/pomodoro.ts`
**Depends on**: None
**Reuses**: none
**Requirement**: POMO-01, POMO-03

**Done when**:

- [x] Commands start/pause/resume/skip/reset and clock elapse follow spec ACs
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T2: Pomodoro preferences

**What**: `pomodoro` field in `Preferences`, defaults 25/5/15/4/sound/enabled, deep merge + clamp in `withDefaults`.
**Where**: `src/shared/preferences.ts`
**Depends on**: T1
**Reuses**: `withDefaults` notifications merge pattern
**Requirement**: POMO-03

**Done when**:

- [x] Older stored prefs without `pomodoro` get defaults
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: quick

---

### T3: Pomodoro main service

**What**: `PomodoroService` with injected `now`/`notify`/`broadcast`/`load`/`save`/`settings`; schedules a timeout to `endsAt`, notifies on finish, restores silently.
**Where**: `src/main/services/pomodoro.ts`
**Depends on**: T2
**Reuses**: `notify()` signature from `src/main/index.ts`
**Requirement**: POMO-02, POMO-03

**Done when**:

- [x] Notification titles, bodies and silent flag match spec
- [x] Gate check passes: `npm test`

**Tests**: unit
**Gate**: build

---

### T4: Pomodoro IPC wiring

**What**: `pomodoro:get`, `pomodoro:command` channels and `pomodoro:state` event; service created in main; prefs change resets when disabled.
**Where**: `src/main/index.ts`
**Depends on**: T3
**Reuses**: handlers map, `send`, `kvGet`/`kvSet`
**Requirement**: POMO-01, POMO-03

**Done when**:

- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T5: Pomodoro sidebar widget

**What**: `PomodoroWidget` (label, `mm:ss`, cycle dots, play/pause, skip, reset) in the sidebar footer, hidden when disabled.
**Where**: `src/renderer/src/features/pomodoro/PomodoroWidget.tsx`
**Depends on**: T4
**Reuses**: `IconButton`, `useEvent`, `call`
**Requirement**: POMO-01

**Done when**:

- [x] Walk: start, pause, resume, skip, reset from the widget
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

### T6: Pomodoro preferences section

**What**: "Pomodoro" section in Preferências: enable toggle, three durations, cycles, sound.
**Where**: `src/renderer/src/features/settings/PreferencesView.tsx`
**Depends on**: T5
**Reuses**: `Section`, `Toggle`, `savePrefs`
**Requirement**: POMO-03

**Done when**:

- [x] Walk: change focus to 10 and see "10:00" in the idle widget
- [x] Gate check passes: `npm run typecheck && npm test`

**Tests**: none
**Gate**: build

---

## Checks

**C1** - Start from idle runs the current phase ending at now + duration; focus = focusMin minutes (POMO-01, AC 1)
Proof: `npx vitest run tests/pomodoro.test.ts -t "start runs the idle phase"`

**C2** - Running view shows `mm:ss` and the phase label Foco / Pausa / Pausa longa (POMO-01, AC 2)
Proof: `npx vitest run tests/pomodoro.test.ts -t "view shows label and clock"`

**C3** - Focus end goes to Pausa longa when completed focus reaches cyclesBeforeLong, else Pausa (POMO-01, AC 3)
Proof: `npx vitest run tests/pomodoro.test.ts -t "focus end picks short or long break"`

**C4** - Any break end goes to Foco (POMO-01, AC 4)
Proof: `npx vitest run tests/pomodoro.test.ts -t "break end returns to focus"`

**C5** - Long break end resets completed focus to 0 (POMO-01, AC 5)
Proof: `npx vitest run tests/pomodoro.test.ts -t "long break resets the cycle"`

**C6** - Clock end leaves next phase idle with full duration (POMO-01, AC 6)
Proof: `npx vitest run tests/pomodoro.test.ts -t "clock end leaves next phase idle"`

**C7** - Pause freezes remaining time and resume continues from it (POMO-01, AC 7)
Proof: `npx vitest run tests/pomodoro.test.ts -t "pause and resume keep remaining"`

**C8** - Skip advances like completion, idle, without notification (POMO-01, AC 8)
Proof: `npx vitest run tests/pomodoro.test.ts tests/pomodoro-service.test.ts -t "skip"`

**C9** - Reset returns to idle Foco with 0 completed (POMO-01, AC 9)
Proof: `npx vitest run tests/pomodoro.test.ts -t "reset returns to idle focus"`

**C10** - Focus end notifies "Foco concluído 🍅" naming the next break and minutes (POMO-02, AC 1)
Proof: `npx vitest run tests/pomodoro-service.test.ts -t "focus end notifies"`

**C11** - Break end notifies "Pausa encerrada" naming focus and minutes (POMO-02, AC 2)
Proof: `npx vitest run tests/pomodoro-service.test.ts -t "break end notifies"`

**C12** - Notification is silent exactly when pomodoro.sound is off (POMO-02, AC 3)
Proof: `npx vitest run tests/pomodoro-service.test.ts -t "sound setting"`

**C13** - Defaults are 25/5/15/4, sound on, enabled on (POMO-03, AC 1)
Proof: `npx vitest run tests/pomodoro.test.ts -t "defaults"`

**C14** - Durations clamp to 1–180 and cycles to 1–12, rounded (POMO-03, AC 2)
Proof: `npx vitest run tests/pomodoro.test.ts -t "clamps settings"`

**C15** - Idle view uses the current duration setting (POMO-03, AC 3)
Proof: `npx vitest run tests/pomodoro.test.ts -t "idle view follows settings"`

**C16** - Restart restores the saved state (POMO-03, AC 4)
Proof: `npx vitest run tests/pomodoro-service.test.ts -t "restores saved state"`

**C17** - Restart past endsAt completes the phase silently (POMO-03, AC 5)
Proof: `npx vitest run tests/pomodoro-service.test.ts -t "overdue phase completes silently"`

**C18** - Disabling resets the timer; widget hidden (POMO-03, AC 6)
Proof: `npx vitest run tests/pomodoro.test.ts tests/pomodoro-service.test.ts -t "disabling resets"`

**C21** - With Pomodoro off the sidebar shows no widget; turning it on shows "Foco" idle (POMO-03, AC 6)
Proof: walk - Preferências › Pomodoro › uncheck "Mostrar o Pomodoro na barra lateral": widget gone; check it: "01:00 Foco" idle

**C19** - Pause when idle and resume when not paused leave state unchanged (edge cases)
Proof: `npx vitest run tests/pomodoro.test.ts -t "invalid commands are no-ops"`

**C20** - Missing or invalid saved state starts idle Foco with 0 completed (edge cases)
Proof: `npx vitest run tests/pomodoro.test.ts -t "sanitizes stored state"`

---

## Handoff

**Settled mid-build:** 2026-11-03 - user chose "Commit base do WIP (Recomendado)": pending work committed as `91b3c51` before T1.
**Dispatched:** Verifier at `5d6b37f` (diff `91b3c51..5d6b37f`) - returned FAIL, 4 findings
**Walked:** 2026-11-03, built app (`npm run build`) launched with `IAIDE_USER_DATA=<scratch profile>` and an `IAIDE_DRIVER` script clicking the widget's aria-labelled buttons. P1 ciclo: idle "25:00 Foco" → Iniciar → "24:58" after 2 s → Pausar holds "24:58" for 2 s → Retomar continues → Pular "05:00 Pausa" → Resetar "25:00 Foco". P1 config: Preferências › Pomodoro › Foco = 1 → widget "01:00 Foco"; Pausa longa = 999 → field shows 180. Iniciar 1 min → after 61 s widget "05:00 Pausa" idle (notification fired; not capturable by the driver). Relaunch with a running focus → "00:44 Foco" still counting. Unchecking "Mostrar o Pomodoro" hides the widget; re-checking shows "01:00 Foco" idle. Walk found a stale-clock frame ("25:03" right after Iniciar) - fixed in `fix(pomodoro): read clock at render time`.
