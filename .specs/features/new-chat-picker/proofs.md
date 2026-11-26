# new-chat-picker proofs

**HEAD**: 9b770ef
**Tree**: clean
**Result**: 21 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `browser captures/sidebar-projetos.running.png` | - | - | pass |
| C2 | `npx vitest run tests/menus.test.ts -t "new chat menu lists every project in sidebar order"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/menus.test.ts -t "new chat menu without projects"` | 1 | 1 | pass |
| C4 | `walk - olho ligado, + → projeto escondido: aparece a worktree na barra e um terminal claude novo nela, na view` | - | - | pass (Walked) |
| C5 | `npx vitest run tests/worktrees.test.ts -t "main branch chat uses the worktree already on main"` | 2 | 2 | pass |
| C6 | `npx vitest run tests/worktrees.test.ts -t "main branch chat creates an ephemeral main worktree"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/worktrees.test.ts -t "main branch chat leaves the principal branch alone"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/worktrees.test.ts -t "main branch chat follows origin HEAD"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/worktrees.test.ts -t "main branch chat without a principal branch"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/worktrees.test.ts -t "main branch chat refuses an existing folder"` | 1 | 1 | pass |
| C11 | `walk - abrir o menu e apertar Esc: nenhum terminal novo, nenhuma worktree nova` | - | - | pass (Walked) |
| C12 | `walk - após C4 num projeto sem worktree na main, a linha main aparece no projeto na hora` | - | - | pass (Walked) |
| C13 | `npx vitest run tests/worktrees.test.ts -t "main branch chat tracks a remote-only branch"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/worktrees.test.ts -t "main branch chat reuses the created worktree"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/worktrees.test.ts -t "main branch chat prefers main over master"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/worktrees.test.ts -t "main branch chat uses master when there is no main"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/worktrees.test.ts -t "main branch chat replaces slashes in the folder name"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/worktrees.test.ts -t "main branch chat recreates a worktree whose folder is gone"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/worktrees.test.ts -t "main branch chat follows the chosen principal"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| NC-10: drop the folder-exists guard (git alone decides) | `src/main/services/git.ts:305` | yes |
| NC-08: master beats main when both exist locally (moved into principal() by the merge of principal-branch) | `src/main/services/git.ts:440` | yes |
| NC-06: keep / in the folder name (nested dirs) | `src/main/services/git.ts:305` | yes |
