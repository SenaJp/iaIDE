# merged-worktree-cleanup proofs

**HEAD**: ab489e8
**Tree**: clean
**Result**: 30 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/worktree-cleanup.test.ts -t "removes a merged idle clean worktree"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "removes folder and branch"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps a branch git refuses to delete"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/worktree-cleanup.test.ts -t "keeps a dirty worktree"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps an unmerged branch"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps a branch with no own commit"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/worktree-cleanup.test.ts -t "one hour boundary"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/worktree-cleanup.test.ts -t "keeps a busy worktree"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/worktree-cleanup.test.ts -t "keeps main locked and detached"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/worktree-cleanup.test.ts -t "no principal branch removes nothing"` | 1 | 1 | pass |
| C11 | `walk - log da varredura no main ao abrir, ao fechar um terminal e após o intervalo (encurtado no walk)` | - | - | pass (Walked) |
| C12 | `walk - worktree mergeada e envelhecida some da barra lateral depois da varredura` | - | - | pass (Walked) |
| C13 | `npx vitest run tests/worktree-cleanup.test.ts -t "cleanup message"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/attention.test.ts -t "cleanup goes only to the center"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/attention.test.ts -t "readInboxItem marks one item"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/attention.test.ts -t "cleanup respects the center preference"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "failed remove keeps the branch"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "prunes a missing folder"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/worktree-cleanup.test.ts -t "default branch order"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps an untracked file hidden by showUntrackedFiles` | 1 | 1 | pass |
| C21 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "reset to main after own commits keeps it"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "a fast-forward of main is not an own commit"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "a merged branch checked out again in a new worktree ` | 1 | 1 | pass |
| C24 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "idle time counts from the merge into main"` | 1 | 1 | pass |
| C25 | `npx vitest run tests/worktree-cleanup-held.test.ts -t "items made before the window loads reach it once it doe` | 1 | 1 | pass |
| C26 | `npx vitest run tests/attention.test.ts -t "inboxClick reads a cleanup item and opens the chat of an attention ` | 1 | 1 | pass |
| C27 | `npx vitest run tests/worktree-cleanup.test.ts -t "IAIDE_SWEEP_MS parsing"` | 1 | 1 | pass |
| C28 | `npx vitest run tests/worktree-cleanup-service.test.ts -t "keeps an unmerged tip the reflogs no longer hold"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C6 a branch whose reflog holds only its creation counts as having its own commit | `src/shared/worktreeCleanup.ts:106` | yes |
| C5 the ancestor check is reversed, so a branch ahead of main counts as merged | `src/main/services/git.ts:315` | yes |
| C15 clicking an unread cleanup item opens a chat for the removed worktree instead of only marking it read | `src/shared/attention.ts:185` | yes |
