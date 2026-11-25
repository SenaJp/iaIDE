# sidebar-running-filter proofs

**HEAD**: aa23ff7
**Tree**: clean
**Result**: 15 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/chat-cards.test.ts -t "running filter label"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/chat-cards.test.ts -t "in flight states"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/chat-cards.test.ts -t "running only keeps in flight chats"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/chat-cards.test.ts -t "running only adds live chats missing from the query"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/chat-cards.test.ts -t "path in flight"` | 1 | 1 | pass |
| C6 | `walk - filter on with no chat in flight shows "Nenhum chat em execução"` | - | - | pass (Walked) |
| C7 | `npx vitest run tests/chat-cards.test.ts -t "running filter preference"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/chat-cards.test.ts -t "running filter off keeps the usual list"` | 1 | 1 | pass |
| C9 | `walk - toggle the eye with one running chat, restart, toggle back` | - | - | pass (Walked) |
| C10 | `npx vitest run tests/chat-cards.test.ts -t "filter hides groups without chats in flight"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/chat-cards.test.ts -t "tab on screen stays listed"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/chat-cards.test.ts -t "worktree on screen stays listed"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/chat-cards.test.ts -t "nested worktree owns its chats"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C3 the filter drops a pinned chat that is in flight (RF-03 'estejam ou não fixados') | `src/shared/chats.ts:82` | yes |
| C4 (re-pointed) ChatList does not pass the worktree path - the path is now required inside `runningOnly`, so the type check holds it | `src/renderer/src/features/sidebar/ChatList.tsx:36` | yes |
| C7 (re-pointed) clicking the eye always stores true - the toggle moved from Sidebar.tsx into toggleRunningOnly | `src/shared/preferences.ts:41` | yes |
