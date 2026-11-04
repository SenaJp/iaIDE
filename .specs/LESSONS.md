# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Plan/Checks)

Corroborated across multiple features. Safe to apply as guidance.

### L-001 - Put renderer visibility/display rules in a pure shared view function with a unit test; React components have no DOM tests here, so rules left in them survive mutation.
- signal: `surviving_mutant` · recurrence: 3 feature(s) · scope: `renderer` · harmful: 0
- features: pomodoro, background, context-menus
- evidence: mutations.json C18 (renderer) (+2 more)
- last seen: 2026-11-03T21:47:05Z

## Candidates (under observation - do NOT load as guidance yet)

Seen once or not yet corroborated. Tracked, not trusted.

### L-002 - Test threshold comparisons with a counter already past the threshold (settings lowered mid-cycle), not only at the exact boundary.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: pomodoro
- evidence: mutations.json C3 (shared)
- last seen: 2026-11-03T21:20:51Z

### L-003 - Sanitizers of stored state must reject negative durations and timestamps, with a test per rejected shape.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: pomodoro
- evidence: sanitizeState pomodoro.ts (shared)
- last seen: 2026-11-03T21:20:51Z

### L-004 - When a rule restricts URLs (https only), check the final response URL after redirects, not only the input.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: background
- evidence: downloadImage redirect (main)
- last seen: 2026-11-03T21:33:52Z

### L-005 - Validate file names with one anchored regex including the dot and extension; split('.').pop() accepts names with no dot.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: background
- evidence: isImageName (shared)
- last seen: 2026-11-03T21:33:52Z

### L-006 - Mapping a path to its worktree must pick the longest matching prefix; worktrees can be nested inside the main checkout.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: context-menus
- evidence: sessionMenu.worktreeOf (renderer)
- last seen: 2026-11-03T21:47:05Z

### L-007 - Test enablement thresholds at the boundary value (1), not only at 0 and a value well above.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: context-menus
- evidence: mutations.json C13 (shared)
- last seen: 2026-11-03T21:47:05Z

### L-008 - Give every parser rule a test case on both sides of it, not only the common shape.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: env-editor
- evidence: C11 src/shared/env.ts rest.search (shared)
- last seen: 2026-11-04T13:55:09Z

### L-009 - Assert the exact serialized output, not only that it reads back.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: env-editor
- evidence: C14 tests/env.test.ts quoteValue (shared)
- last seen: 2026-11-04T13:55:09Z

### L-010 - Test byte limits with multi-byte text.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: env-editor
- evidence: C21 src/main/services/envFiles.ts Buffer.byteLength (main)
- last seen: 2026-11-04T13:55:09Z

### L-011 - Test empty values next to every delimiter rule.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: env-editor
- evidence: C11 src/shared/env.ts ASSIGN (shared)
- last seen: 2026-11-04T13:55:09Z

### L-012 - Round-trip files with mixed line endings when promising byte-for-byte writes.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: env-editor
- evidence: C12 src/shared/env.ts parseEnv (shared)
- last seen: 2026-11-04T13:55:09Z

### L-013 - Set file modes with chmod; the mode option of writeFileSync is masked by the umask.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: env-editor
- evidence: C19 src/main/services/envFiles.ts writeFileSync mode (main)
- last seen: 2026-11-04T13:55:09Z

### L-014 - A textarea turns CRLF into LF; restore line endings before comparing or saving.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: env-editor
- evidence: EnvPanel.tsx textarea onChange (renderer)
- last seen: 2026-11-04T13:55:09Z

### L-015 - Put renderer visibility/display rules in a pure shared view function with a unit test; React components have no DOM tests here, so rules left in them survive mutation.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: env-editor
- evidence: C9 C10 EnvPanel.tsx reveal wiring (renderer)
- last seen: 2026-11-04T13:55:09Z

### L-016 - When a caller detects a no-op by reference identity, assert the reducer returns the same object with toBe, not an equal one with toEqual.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: music
- evidence: C28 tests/music.test.ts (shared)
- last seen: 2026-11-04T14:41:39Z

### L-017 - Test a view function with the transient state differing from the saved preference, so it cannot read the wrong source.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: music
- evidence: C3 tests/music.test.ts (shared)
- last seen: 2026-11-04T14:41:39Z

### L-018 - Every guard in a reducer gets a test of the guarded state staying unchanged.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: music
- evidence: C6 src/shared/music.ts (shared)
- last seen: 2026-11-04T14:41:39Z

### L-019 - Filter a catalog test by the property the criterion names, not by a category that happens to coincide with it.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: music
- evidence: C27 tests/music.test.ts (shared)
- last seen: 2026-11-04T14:41:39Z

### L-020 - A goal that depends on renderer code gets its own walk check, not only a unit check of the data it reads.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: music
- evidence: C11 checks (renderer)
- last seen: 2026-11-04T14:41:39Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
