# sidebar-chats proofs

**HEAD**: c34d974
**Tree**: clean
**Result**: 23 pass, 0 fail; mutations 0 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/project-pin.test.ts -t "quick chat opens in the main worktree"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/project-pin.test.ts -t "quick chat falls back to the repo path"` | 1 | 1 | pass |
| C3 | `walk - click "Novo chat" on a project: tab "claude" opens in the principal worktree, no dialog, git branch unc` | - | - | pass (Walked) |
| C4 | `npx vitest run tests/menus.test.ts -t "project menu items in order"` | 1 | 1 | pass |
| C5 | `walk - click the branch icon on a project row: dialog "Nova demanda em <projeto>" opens` | - | - | pass (Walked) |
| C6 | `npx vitest run tests/indexer.test.ts -t "ignores the opening /clear and follows the latest ai-title"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/indexer.test.ts -t "flags background sessions"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/indexer.test.ts -t "sidebar list hides background and empty sessions"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/chat-cards.test.ts -t "open tab without transcript is listed"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/indexer.test.ts -t "full list keeps background sessions flagged"` | 1 | 1 | pass |
| C11 | `walk - open the Sessões panel of the worktree holding a bg session: its row shows "background"` | - | - | pass (Walked) |
| C12 | `npx vitest run tests/hook-bridge.test.ts -t "rebinds a tab only on clear or resume"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/indexer.test.ts -t "version bump flags old background sessions"` | 1 | 1 | pass |
| C14 | `walk - a chat with a long title shows 2 lines ending in "…" and a status/time line under it` | - | - | pass (Walked) |
| C15 | `npx vitest run tests/chat-cards.test.ts -t "pending status"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/chat-cards.test.ts -t "running status"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/chat-cards.test.ts -t "idle and closed status"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/chat-cards.test.ts -t "card time"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/chat-cards.test.ts -t "card edge"` | 1 | 1 | pass |
| C20 | `walk - hover a card: both buttons appear; pin moves it up; double-click renames; right-click opens the chat me` | - | - | pass (Walked) |
| C21 | `npx vitest run tests/chat-cards.test.ts -t "active card"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
