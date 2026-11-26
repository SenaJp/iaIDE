# old-cleanup proofs

**HEAD**: 4a0ee89
**Tree**: clean
**Result**: 44 pass, 0 fail; mutations 5 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `walk - open a worktree: the trash button sits right of the panel toggle, on main and non-main worktrees` | - | - | pass (Walked) |
| C2 | `walk - cleanupDays 7: the dialog field shows 7` | - | - | pass (Walked) |
| C3 | `walk - scratch repo with an old merged worktree and an old dirty one: both listed, the dirty one with "Alteraç` | - | - | pass (Walked) |
| C4 | `walk - change 7 to 30: lists shrink; Preferências shows 30` | - | - | pass (Walked) |
| C5 | `npx vitest run tests/cleanup-service.test.ts -t "run recomputes and cleans the preview"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/cleanup.test.ts -t "nothing to clean"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/cleanup.test.ts -t "days field validation"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/cleanup.test.ts -t "old chats are selected"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/cleanup.test.ts -t "spares pinned chats"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/cleanup.test.ts -t "spares chats with an open tab"` | 1 | 1 | pass |
| C36 | `npx vitest run tests/cleanup.test.ts -t "open tab sessions sent to the cleanup"` | 1 | 1 | pass |
| C36 | `npx vitest run tests/cleanup-service.test.ts -t "spares chats whose tab outlived its claude process"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/cleanup.test.ts -t "spares waiting and unread chats"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/cleanup.test.ts -t "spares chats of skipped worktrees"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/cleanup-service.test.ts -t "run trashes the selected chats"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/cleanup.test.ts -t "worktree activity and age"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/worktrees.test.ts -t "removes a merged worktree and its branch"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/worktrees.test.ts -t "keeps a branch git refuses to delete"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/cleanup.test.ts -t "dirty worktree is kept"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/worktrees.test.ts -t "tells merged from unmerged branches"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/cleanup.test.ts -t "busy locked and detached worktrees are kept"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/cleanup-service.test.ts -t "failed removal is reported and the rest goes on"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/cleanup.test.ts -t "main worktree is never removed"` | 1 | 1 | pass |
| C34 | `npx vitest run tests/cleanup.test.ts -t "worktree containing another worktree is kept"` | 1 | 1 | pass |
| C34 | `npx vitest run tests/cleanup-service.test.ts -t "preview keeps a worktree with another known root inside it"` | 1 | 1 | pass |
| C34 | `npx vitest run tests/worktrees.test.ts -t "cleanup keeps a worktree that holds another worktree"` | 1 | 1 | pass |
| C35 | `npx vitest run tests/cleanup.test.ts -t "worktree on the main branch is kept"` | 1 | 1 | pass |
| C35 | `npx vitest run tests/worktrees.test.ts -t "cleanup keeps the worktree on the main branch"` | 1 | 1 | pass |
| C22 | `walk - clean with an old dirty worktree: the result modal lists it with its project, branch and "Alterações se` | - | - | pass (Walked) |
| C23 | `walk - the result modal shows "N conversa(s) na Lixeira" and "M worktree(s) removida(s)"` | - | - | pass (Walked) |
| C24 | `npx vitest run tests/cleanup.test.ts -t "unsaved work notice"` | 2 | 2 | pass |
| C25 | `npx vitest run tests/cleanup.test.ts -t "open target is the latest chat"` | 1 | 1 | pass |
| C26 | `npx vitest run tests/cleanup.test.ts -t "open target without chat is the worktree"` | 1 | 1 | pass |
| C33 | `npx vitest run tests/cleanup.test.ts -t "cleanup notice has no waiting chip"` | 1 | 1 | pass |
| C27 | `npx vitest run tests/cleanup.test.ts -t "cleanup days default"` | 1 | 1 | pass |
| C28 | `npx vitest run tests/cleanup.test.ts -t "cleanup days clamp"` | 1 | 1 | pass |
| C29 | `npx vitest run tests/cleanup.test.ts -t "boundary is not old"` | 1 | 1 | pass |
| C30 | `npx vitest run tests/worktrees.test.ts -t "no main branch means nothing is merged"` | 1 | 1 | pass |
| C31 | `npx vitest run tests/cleanup-service.test.ts -t "a failed trash goes on"` | 1 | 1 | pass |
| C32 | `npx vitest run tests/worktrees.test.ts -t "removes a worktree whose folder is gone"` | 1 | 1 | pass |
| C37 | `npx vitest run tests/cleanup-service.test.ts -t "fail-safe"` | 2 | 2 | pass |
| C38 | `npx vitest run tests/worktrees.test.ts -t "cleanup measures against the chosen principal"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C30 isMerged asks whether main is in the branch (unmerged work counts as merged) (proof repointed to C18 real-git test) | `src/main/services/git.ts:447` | yes |
| C17/C37 an unreadable git status counts as clean (code moved to the null fail-safe) | `src/main/services/cleanup.ts:124` | yes |
| C20 chats of a worktree whose removal failed are trashed | `src/main/services/cleanup.ts:73` | yes |
| C38 the detected default is not protected when another principal is chosen | `src/main/services/git.ts:438` | yes |
| C38 merges measured against the detected default instead of the chosen principal | `src/main/services/git.ts:432` | yes |
