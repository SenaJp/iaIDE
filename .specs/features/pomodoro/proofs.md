# pomodoro proofs

**HEAD**: 3b2af2b
**Tree**: clean
**Result**: 23 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/pomodoro.test.ts -t "start runs the idle phase"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/pomodoro.test.ts -t "view shows label and clock"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/pomodoro.test.ts -t "focus end picks short or long break"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/pomodoro.test.ts -t "break end returns to focus"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/pomodoro.test.ts -t "long break resets the cycle"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/pomodoro.test.ts -t "clock end leaves next phase idle"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/pomodoro.test.ts -t "pause and resume keep remaining"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/pomodoro.test.ts tests/pomodoro-service.test.ts -t "skip"` | 2 | 2 | pass |
| C9 | `npx vitest run tests/pomodoro.test.ts -t "reset returns to idle focus"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/pomodoro-service.test.ts -t "focus end notifies"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/pomodoro-service.test.ts -t "break end notifies"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/pomodoro-service.test.ts -t "sound setting"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/pomodoro.test.ts -t "defaults"` | 2 | 2 | pass |
| C14 | `npx vitest run tests/pomodoro.test.ts -t "clamps settings"` | 2 | 2 | pass |
| C15 | `npx vitest run tests/pomodoro.test.ts -t "idle view follows settings"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/pomodoro-service.test.ts -t "restores saved state"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/pomodoro-service.test.ts -t "overdue phase completes silently"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/pomodoro.test.ts tests/pomodoro-service.test.ts -t "disabling resets"` | 3 | 3 | pass |
| C21 | `walk - Preferências › Pomodoro › uncheck "Mostrar o Pomodoro na barra lateral": widget gone; check it: "01:00 ` | - | - | pass (Walked) |
| C19 | `npx vitest run tests/pomodoro.test.ts -t "invalid commands are no-ops"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/pomodoro.test.ts -t "sanitizes stored state"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C3 long-break condition >= -> === (counter past threshold never gets a long break) | `src/shared/pomodoro.ts:69` | yes |
| C6 phase end bound shifted by one ms (< -> <=) | `src/shared/pomodoro.ts:91` | yes |
| C18 widget no longer hidden when pomodoro.enabled is off (rule moved from PomodoroWidget.tsx to pomodoroView) | `src/shared/pomodoro.ts:112` | yes |
