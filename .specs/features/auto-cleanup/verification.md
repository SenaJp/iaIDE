# Auto Cleanup verification

**Verdict**: FAIL
**Mutations**: 3 - probed C1, C1, C2
**Proofs**: `proofs.md` at 28de8a1
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C1 says the cleanup runs after the first backfill, but no test sees that order; running it before the backfill (judging chats used outside the app by stale dates, the exact risk the spec names) keeps every proof green | mutation `void watcher.start().then(() => startupCleanup.runOnce())` -> `void startupCleanup.runOnce(); void watcher.start()` at `src/main/index.ts:700` not killed; `tests/startup-cleanup.test.ts` only calls `runOnce()` on the class, the wiring in `index.ts` has no test | move the start sequence into a small testable unit (for example `startThenClean(watcher, startupCleanup)` in `startupCleanup.ts`) and assert with a fake watcher whose `start()` resolves later that `run` is not called before it resolves and is called once after; point C1 at that test | edddb83 |

## Probed and held

- `watcher.start()` awaits `backfill()`, which walks every transcript before resolving, so in the shipped code the run does see refreshed `lastAt` values.
- Once per launch: `ran` is set synchronously before any await; own example with two overlapping `runOnce()` calls (window reload while the first run is still going) ran the cleanup once. `runOnce` has one call site, inside `app.whenReady`, so macOS window reopen cannot reach it.
- `pendingSessions(Object.fromEntries(bridge.live), {})`: with an empty `seen` every idle-after-Stop live session reads as unread, which errs toward keeping. Own example through the real `CleanupService`: a waiting chat, a finished-turn chat, a pinned chat and a chat 1 ms inside the 7-day limit all stayed; only the old unprotected chat went to the Trash. At launch `bridge.live` only holds sessions from terminals opened during the backfill, as the spec assumes.
- Mutations `pending -> {}` (C1) and dropping the `ran` flag (C2) were killed.
