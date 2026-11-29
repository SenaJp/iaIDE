# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Plan/Checks)

Corroborated across multiple features. Safe to apply as guidance.

### L-001 - Put renderer visibility/display rules in a pure shared view function with a unit test; React components have no DOM tests here, so rules left in them survive mutation.
- signal: `surviving_mutant` · recurrence: 8 feature(s) · scope: `renderer` · harmful: 1
- features: pomodoro, background, context-menus, project-pin, left-sidebar-toggle, merged-worktree-cleanup, sidebar-collapse, remote-access
- evidence: mutations.json C18 (renderer) (+7 more)
- last seen: 2026-11-29T16:02:18Z

### L-015 - Put renderer visibility/display rules in a pure shared view function with a unit test; React components have no DOM tests here, so rules left in them survive mutation.
- signal: `spec_precision_gap` · recurrence: 2 feature(s) · scope: `renderer` · harmful: 0
- features: env-editor, scheduled-tasks
- evidence: C9 C10 EnvPanel.tsx reveal wiring (renderer) (+1 more)
- last seen: 2026-11-27T21:21:32Z

### L-022 - Put IPC handler guards in an injected main service with a unit test; src/main/index.ts has no tests, so guards left there survive mutation.
- signal: `surviving_mutant` · recurrence: 2 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace, remote-access
- evidence: src/main/index.ts:202, :502 (mutations survived) (main) (+1 more)
- last seen: 2026-11-29T16:02:18Z

### L-030 - Prove a check the driver cannot walk with a unit test of an extracted handler; never list it as a walk proof.
- signal: `spec_precision_gap` · recurrence: 2 feature(s) · scope: `specs` · harmful: 0
- features: attention, scheduled-tasks
- evidence: proofs.md C24 (specs) (+1 more)
- last seen: 2026-11-27T21:21:33Z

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

### L-021 - Resolve what the renderer sends back by id against main's own data; never trust hashes or paths echoed from the renderer.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace
- evidence: src/main/index.ts:503 (market:install used the renderer's item.ref) (main)
- last seen: 2026-11-04T18:20:33Z

### L-023 - Resolve real paths and refuse symlinks before writing or trashing under a directory checked by name.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace
- evidence: src/main/services/skillInstaller.ts:76 (symlinked .claude/skills) (main)
- last seen: 2026-11-04T18:20:33Z

### L-024 - Validate every value read from disk before it builds a URL that carries a token.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace
- evidence: src/main/services/skillsMarket.ts:230 (repo from .iaide-source.json) (main)
- last seen: 2026-11-04T18:20:33Z

### L-025 - Enforce size limits from listed sizes before downloading and while streaming, not after the body is in memory.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace
- evidence: src/main/services/skillInstaller.ts:119 (size 0 before download) (main)
- last seen: 2026-11-04T18:20:33Z

### L-026 - Replace a folder by swapping through a backup with rollback; never trash the old one before the new one is in place.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace
- evidence: src/main/services/skillInstaller.ts:144 (trash before rename) (main)
- last seen: 2026-11-04T18:20:33Z

### L-027 - Map an HTTP status to a specific cause only when the response headers or body say so.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace
- evidence: src/main/services/skillsMarket.ts:127 (every 403 as rate limit) (main)
- last seen: 2026-11-04T18:20:33Z

### L-028 - Do not cache a failed credential lookup the user can fix while the app runs.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: skills-marketplace
- evidence: src/main/index.ts:185 (null gh token cached) (main)
- last seen: 2026-11-04T18:20:33Z

### L-029 - Put main-process event routing rules in a pure shared function with a unit test; conditions inline in src/main/index.ts have no tests and survive mutation.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: attention
- evidence: mutations.json C5/C45 (src/main/index.ts) (main)
- last seen: 2026-11-04T19:46:38Z

### L-031 - On macOS the app runs with no window; main must not rely on the renderer for sound, navigation or state when no window exists.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: attention
- evidence: src/main/index.ts:269 (window closed on macOS) (main)
- last seen: 2026-11-04T19:46:38Z

### L-032 - Prove each behavior of a two-behavior criterion with an assertion that calls the code under test; asserting a literal proves nothing.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: attention
- evidence: tests/attention.test.ts C22 (tests)
- last seen: 2026-11-04T19:46:38Z

### L-033 - Test time-ordered lists with inputs whose name order disagrees with the time order, so a tie falling back to names cannot pass.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: project-pin
- evidence: mutations.json C4 projectPin.ts now() (renderer)
- last seen: 2026-11-05T17:19:26Z

### L-034 - When moving a SQL ORDER BY into a JS sort, compare accented names both ways; COLLATE NOCASE and localeCompare order them differently.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: project-pin
- evidence: sortProjects vs COLLATE NOCASE (shared) (shared)
- last seen: 2026-11-05T17:19:27Z

### L-035 - Prove a shortcut's effect on state, not only that the key combination is recognised.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: left-sidebar-toggle
- evidence: mutations.json C3/C4 (tests)
- last seen: 2026-11-25T14:11:04Z

### L-036 - Prove dev-server behaviour with a real Vite server, not by asserting config values; Vite reads index.html from disk on every request regardless of watch settings.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `build` · harmful: 0
- features: no-hot-reload
- evidence: electron.vite.config.ts index.html (Vite reads it per request) (build)
- last seen: 2026-11-25T18:08:47Z

### L-037 - When silencing an event, check every channel derived from its state, such as badge counts, not only the event's own notifications.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: quiet-attention
- evidence: src/shared/attention.ts badgeCount (shared)
- last seen: 2026-11-25T18:53:58Z

### L-038 - Force untracked files on when reading dirtiness before deleting anything; user git config can hide them.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: merged-worktree-cleanup
- evidence: src/main/services/git.ts:282 (status without -u) (main)
- last seen: 2026-11-25T19:46:09Z

### L-039 - Before deleting a branch or worktree, check every commit its reflogs hold is reachable from what stays.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: merged-worktree-cleanup
- evidence: src/main/services/git.ts:286 (reset --hard lost commits) (main)
- last seen: 2026-11-25T19:46:09Z

### L-040 - Judge reflog entries by their subject, not their count; fast-forwards and checkouts also add entries.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: merged-worktree-cleanup
- evidence: src/main/services/git.ts:286 (reflog count >1) (main)
- last seen: 2026-11-25T19:46:09Z

### L-041 - Events produced before the window loads or while it is closed must be held and delivered once the renderer asks.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: merged-worktree-cleanup
- evidence: src/main/index.ts:347 (send before window) (main)
- last seen: 2026-11-25T19:46:09Z

### L-042 - Measure an idle window from every event that matters, including the merge, not only the last commit.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: merged-worktree-cleanup
- evidence: src/shared/worktreeCleanup.ts:3 (idle not from merge) (main)
- last seen: 2026-11-25T19:46:10Z

### L-043 - Clamp numeric env overrides with a floor and a default in a tested parser.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: merged-worktree-cleanup
- evidence: src/main/index.ts:335 (IAIDE_SWEEP_MS) (main)
- last seen: 2026-11-25T19:46:10Z

### L-044 - Walk popovers with real mouse input; CSS filter or transform on a hovered ancestor turns position fixed into a clipped child, so portal them.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: project-badge
- evidence: Sidebar.tsx:199 (hover filter + fixed popover) (renderer)
- last seen: 2026-11-25T22:27:13Z

### L-045 - When a surface gets a new background, re-check the contrast of every element drawn on it, not only the main text.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: project-badge
- evidence: Sidebar.tsx:226 (pending chip theme colors) (shared)
- last seen: 2026-11-25T22:27:13Z

### L-046 - A refusal from main must reach the user on screen; logging it and reverting silently fails the criterion.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: project-badge
- evidence: ProjectAppearance.tsx:29 (error only logged) (renderer)
- last seen: 2026-11-25T22:27:13Z

### L-047 - Every approved look decision gets an assertion that a plausible default would fail.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: project-badge
- evidence: projectBadge.ts:89 (grey ink mutation) (shared)
- last seen: 2026-11-25T22:27:13Z

### L-048 - Emoji checks must require emoji presentation or U+FE0F; Extended_Pictographic includes text symbols.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: project-badge
- evidence: projectBadge.ts:112 (© ™ accepted) (shared)
- last seen: 2026-11-25T22:27:13Z

### L-049 - Native menus in walks are driven by stubbing Menu.popup in main; never mark a half-walked check as passed.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: project-badge
- evidence: tasks.md:194 (context menu not walked) (main)
- last seen: 2026-11-25T22:27:13Z

### L-050 - Color derivations get a case where the input equals the background they mix with.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: project-badge
- evidence: projectBadge.ts:85 (panel-colored plate invisible) (shared)
- last seen: 2026-11-25T22:27:13Z

### L-051 - Check that a git branch exists with show-ref --verify refs/heads/<name>, not rev-parse --verify, which also accepts revisions like master~0 or main@{0}
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: principal-branch
- evidence: src/main/services/git.ts setPrincipal (main)
- last seen: 2026-11-26T14:05:42Z

### L-052 - Test a count threshold at its boundary value of 1, not only at a larger example
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: principal-branch
- evidence: C18, C20 (tests)
- last seen: 2026-11-26T14:05:42Z

### L-053 - Give each guard in a service method a test that reaches it, so removing the guard fails a test
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: principal-branch
- evidence: src/main/services/git.ts checkoutPrincipal (main)
- last seen: 2026-11-26T14:05:42Z

### L-054 - Compare folders by identity (stat dev and inode) rather than by path text, so symlinks and letter case cannot slip past a guard
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: git-init-on-add
- evidence: src/main/services/git.ts initRefusal (main)
- last seen: 2026-11-26T14:17:26Z

### L-055 - Assert the exact error message a failure path promises, not only that it rejects
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: git-init-on-add
- evidence: C4 (tests)
- last seen: 2026-11-26T14:17:26Z

### L-056 - When a rule picks between fallbacks, test a fixture where several candidates exist at once, not only one
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main-git` · harmful: 0
- features: new-chat-picker
- evidence: verification.md F1 (git.ts:265) (main-git)
- last seen: 2026-11-26T14:18:15Z

### L-057 - Test an app-side guard with input the underlying tool would accept, and assert the app's own message
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main-git` · harmful: 0
- features: new-chat-picker
- evidence: verification.md F2 (git.ts:268) (main-git)
- last seen: 2026-11-26T14:18:15Z

### L-058 - Cover each name transformation the spec states with an input that triggers it
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main-git` · harmful: 0
- features: new-chat-picker
- evidence: verification.md F3 (git.ts:269) (main-git)
- last seen: 2026-11-26T14:18:15Z

### L-059 - Treat git worktrees whose folder is gone (prunable) as absent before choosing a worktree path
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main-git` · harmful: 0
- features: new-chat-picker
- evidence: verification.md F4 (NC-13) (main-git)
- last seen: 2026-11-26T14:18:15Z

### L-060 - Before removing a worktree folder, check that no other worktree root lives inside it; git deletes nested worktrees with it.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `git` · harmful: 0
- features: old-cleanup
- evidence: verification.md finding 1 (nested worktree) (git)
- last seen: 2026-11-26T20:36:28Z

### L-061 - Never delete the repository's main branch in any cleanup, even when git branch -d would accept it.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `git` · harmful: 0
- features: old-cleanup
- evidence: verification.md finding 2 (main branch deleted) (git)
- last seen: 2026-11-26T20:36:28Z

### L-062 - Main's live terminal list is not the renderer's tab list; take what the user sees from the renderer.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: old-cleanup
- evidence: verification.md finding 3 (open tab) (main)
- last seen: 2026-11-26T20:36:28Z

### L-063 - Prove fail-safe defaults and git facts with tests that make the dependency fail or use real git, not only the pure verdict.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: old-cleanup
- evidence: mutations.json C17/C30 (tests)
- last seen: 2026-11-26T20:36:28Z

### L-064 - Test every modifier negative case on each platform branch of a key rule, not only on macOS.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shortcuts` · harmful: 0
- features: sidebar-collapse
- evidence: shortcuts.ts:21 (C8) (shortcuts)
- last seen: 2026-11-27T13:33:31Z

### L-065 - Put the main-process decision of what a hook event announces in a pure shared function tested with the status the bridge returns; wiring left in index.ts survives mutation.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: waiting-reason
- evidence: src/main/index.ts:269 (C21) (main)
- last seen: 2026-11-27T20:26:30Z

### L-066 - Before writing hook-state rules, capture real payloads (claude -p with hooks that dump stdin) and walk a real background turn: task-notification and subagent hand-back arrive as UserPromptSubmit.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `hooks` · harmful: 0
- features: waiting-reason
- evidence: WR-27 (hooks)
- last seen: 2026-11-27T20:26:30Z

### L-067 - Count user-facing text limits in code points, not UTF-16 units, and test them with emoji.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: scheduled-tasks
- evidence: src/shared/tasks.ts:76-78 (C3, C4) (shared)
- last seen: 2026-11-27T21:21:31Z

### L-068 - Put main-process event routing rules in a pure shared function with a unit test; conditions inline in src/main/index.ts have no tests and survive mutation.
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: scheduled-tasks
- evidence: src/main/index.ts isBusy (C15) (main)
- last seen: 2026-11-27T21:21:33Z

### L-069 - Say in the spec whether each new desktop notification follows the notifications switch in Preferências.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `specs` · harmful: 0
- features: scheduled-tasks
- evidence: src/main/index.ts scheduler notify (TSK-15, TSK-20, TSK-21) (specs)
- last seen: 2026-11-27T21:21:34Z

### L-070 - Apply a not-in-the-past rule only to a value the user changed, or saved records become uneditable once their date passes.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: scheduled-tasks
- evidence: src/main/services/taskStore.ts:65 (TSK-06) (shared)
- last seen: 2026-11-27T21:21:35Z

### L-071 - Put an example exactly on every bound a rule compares (midnight, >= vs >), not only values well inside each range.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: project-view
- evidence: src/shared/projectView.ts:134 (shared)
- last seen: 2026-11-29T15:25:41Z

### L-072 - Test a path-inside-root guard with a sibling folder that shares the root's prefix (repo vs repo-evil).
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: project-view
- evidence: src/main/services/readme.ts:27 (main)
- last seen: 2026-11-29T15:25:41Z

### L-073 - When a count excludes a state (running without pending), the test needs one item that has both states.
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: project-view
- evidence: src/shared/projectView.ts:221 (shared)
- last seen: 2026-11-29T15:25:41Z

### L-074 - A chat known only from an open tab must take its owner from the tab's cwd; never derive ownership from live hook state alone.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: project-view
- evidence: PVF-03 / src/shared/projectView.ts:67 (renderer)
- last seen: 2026-11-29T15:25:41Z

### L-075 - Markdown from repos (READMEs) carries raw HTML; react-markdown without rehype-raw prints it, so strip tags outside code spans first.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: project-view
- evidence: PVR-03 / src/shared/readme.ts (renderer)
- last seen: 2026-11-29T15:25:41Z

### L-076 - Before check_proofs, map every walk-proof check to a sentence in the Walked line; a check not named there is not walked.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `specs` · harmful: 0
- features: project-view
- evidence: tasks.md Walked (specs)
- last seen: 2026-11-29T15:25:41Z

### L-077 - Do not hide a field a criterion says SHALL show to reduce redundancy under a filter without a criterion allowing it.
- signal: `spec_deviation` · recurrence: 1 feature(s) · scope: `renderer` · harmful: 0
- features: project-view
- evidence: PVC-03 / ProjectView.tsx:199 (renderer)
- last seen: 2026-11-29T15:25:41Z

### L-078 - An allowlist proxied to a dev server must name exact prefixes; a generic resolver prefix such as Vite's /@id/ reaches any file the server can read.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: remote-access
- evidence: src/main/services/remote/static.ts:40 (C19) (main)
- last seen: 2026-11-29T16:02:18Z

### L-079 - Rate limits over a time window need a test with misses on both sides of the window edge; a fixed window reset by the first miss lets a burst through.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: remote-access
- evidence: src/main/services/remote/tokens.ts:26 (C17) (main)
- last seen: 2026-11-29T16:02:18Z

### L-080 - Test character limits with multi-byte text; String.length counts UTF-16 units, not characters.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `shared` · harmful: 0
- features: remote-access
- evidence: src/shared/remote.ts:43 (C35) (shared)
- last seen: 2026-11-29T16:02:18Z

### L-081 - A cache shared by subscribers must be dropped when the last one leaves, with a test that leaves and comes back between updates.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: remote-access
- evidence: src/main/services/remote/mirror.ts:137 (C31) (main)
- last seen: 2026-11-29T16:02:18Z

### L-082 - A CA the user installs as a trusted root must carry critical name constraints for the only names it serves.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `main` · harmful: 0
- features: remote-access
- evidence: src/main/services/remote/certs.ts:72 (C49) (main)
- last seen: 2026-11-29T16:02:18Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
