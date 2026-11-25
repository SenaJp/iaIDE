# merged-worktree-cleanup proofs

**HEAD**: 6d225a6
**Tree**: clean
**Result**: 21 pass, 0 fail; mutations 0 killed, 0 not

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
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
