# sidebar-running-filter proofs

**HEAD**: 3932ac4
**Tree**: clean
**Result**: 11 pass, 0 fail; mutations 0 killed, 0 not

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
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
