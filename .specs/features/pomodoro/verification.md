# Pomodoro verification

**Verdict**: FAIL
**Mutations**: 3 - probed C3, C6, C18
**Proofs**: `proofs.md` at 5d6b37f
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C3: the long-break rule can become `done === cyclesBeforeLong` and no test fails. A counter already past the threshold (for example `cyclesBeforeLong` lowered from 4 to 2 at `completedFocus` 3) would then never reach a long break | mutation `C3 long-break condition >= -> ===` not killed. At HEAD the case works: own example `completedFocus 3, cycles 2 -> longBreak 4 -> focus 0` passes | in `focus end picks short or long break`, add a focus that ends with `completedFocus` already >= `cyclesBeforeLong` and assert `longBreak` || b922625 |
| C18: no test or walk covers "widget hidden". The Test Coverage Matrix puts `src/renderer/**` at build gate + walk, but C18 names only a unit test of `settingsChanged` | mutation `C18 widget no longer hidden when pomodoro.enabled is off` (`PomodoroWidget.tsx:27`) not killed | add a walk to C18: turn Pomodoro off in Preferências, the widget disappears from the sidebar footer, turn it on, the widget shows `Foco` idle || df53fe3 |
| C18: no test covers the reset at boot when Pomodoro is off (`d.settings().enabled ? restored : initialPomodoro()`, `services/pomodoro.ts:29`). AC 6 is a WHERE rule, so it applies at boot too | `disabling resets` exercises only `settingsChanged()`. No test builds the service with `enabled: false` and a saved running state | add a service test: stored running focus + `enabled: false` -> state is `initialPomodoro()`, saved, and no notification after the old `endsAt` || b922625 |
| Edge case "saved state invalid -> Foco idle, 0": `sanitizeState` accepts a paused state with a negative `pausedRemainingMs`. The widget would then show `-1:00` and Retomar would finish the phase at once | own example `sanitizeState({phase:'shortBreak',status:'paused',pausedRemainingMs:-60000,completedFocus:2})` returns it unchanged instead of `initialPomodoro()`. C20's `sanitizes stored state` tries only null, an unknown phase and running with `endsAt: null` | reject `pausedRemainingMs < 0` in `sanitizeState` (`pomodoro.ts:127`) and add that case to `sanitizes stored state` || b922625 |

Mutation `C6 phase end bound shifted by one ms (< -> <=)` was killed by `clock end leaves next phase idle`. Own example 1 (AC 3/5 with the counter past the threshold) passes at HEAD. Both throwaway tests were deleted.
