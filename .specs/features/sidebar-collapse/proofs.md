# sidebar-collapse proofs

**HEAD**: f504cee
**Tree**: clean
**Result**: 11 pass, 0 fail; mutations 0 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/sidebar-collapse.test.ts -t "worktree click"` | 3 | 3 | pass |
| C2 | `npx vitest run tests/sidebar-collapse.test.ts -t "chats open by default"` | 2 | 2 | pass |
| C3 | `npx vitest run tests/sidebar-collapse.test.ts -t "worktree hint"` | 2 | 2 | pass |
| C4 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapse all label"` | 4 | 4 | pass |
| C5 | `npx vitest run tests/sidebar-collapse.test.ts -t "toggle all projects"` | 4 | 4 | pass |
| C6 | `npx vitest run tests/sidebar-collapse.test.ts -t "toggle all chats"` | 2 | 2 | pass |
| C7 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapsed preferences"` | 3 | 3 | pass |
| C8 | `npx vitest run tests/sidebar-collapse.test.ts -t "collapse all key"` | 4 | 4 | pass |
| C9 | `walk - worktree click twice, collapse all, expand one project, expand all, restart, ⌘⇧E in terminal` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
