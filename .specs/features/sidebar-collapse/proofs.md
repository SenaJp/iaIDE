# sidebar-collapse proofs

**HEAD**: 6487415
**Tree**: clean
**Result**: 10 pass, 1 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/sidebar-collapse.test.ts -t "worktree click" (also selects "worktree click on what is on ` | 0 | 0 | **no test ran** |
| C2 | `npx vitest run tests/sidebar-collapse.test.ts -t "chats open by default"` | 2 | 2 | pass |
| C3 | `npx vitest run tests/sidebar-collapse.test.ts -t "worktree hint"` | 2 | 2 | pass |
| C4 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapse all label"` | 4 | 4 | pass |
| C5 | `npx vitest run tests/sidebar-collapse.test.ts -t "toggle all"` | 8 | 8 | pass |
| C6 | `npx vitest run tests/sidebar-collapse.test.ts -t "toggle all chats"` | 2 | 2 | pass |
| C7 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapsed preferences"` | 4 | 4 | pass |
| C8 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapse all key"` | 4 | 4 | pass |
| C9 | `walk - worktree click twice, collapse all, expand one project, expand all, restart, ⌘⇧E in terminal` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C8 Shift no longer required off macOS (Ctrl+E matches) | `src/shared/shortcuts.ts:21` | yes |
| C5/C6 collapse-all skips worktrees the eye filter hides | `src/shared/sidebarCollapse.ts:60` | yes |
| C1 every worktree click counts as a click on the open one | `src/shared/sidebarCollapse.ts:34` | yes |
