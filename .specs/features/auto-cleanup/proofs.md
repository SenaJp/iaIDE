# auto-cleanup proofs

**HEAD**: 2cf10c7
**Tree**: clean
**Result**: 11 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/startup-cleanup.test.ts -t "runs once with the configured days"` | 2 | 2 | pass |
| C2 | `npx vitest run tests/startup-cleanup.test.ts -t "only once per launch"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/startup-cleanup.test.ts -t "off does nothing"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/startup-cleanup.test.ts -t "defaults on"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/startup-cleanup.test.ts -t "summary counts"` | 2 | 2 | pass |
| C6 | `npx vitest run tests/startup-cleanup.test.ts -t "summary counts kept work"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/startup-cleanup.test.ts -t "nothing removed"` | 2 | 2 | pass |
| C8 | `walk - Preferências › Limpeza › uncheck "Limpar automaticamente ao abrir o app"; relaunch with an old chat, it` | - | - | pass (Walked) |
| C9 | `npx vitest run tests/startup-cleanup.test.ts -t "failure is logged"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C1 the automatic cleanup runs before the first backfill, judging chats used outside the app by stale dates (order moved from index.ts into startThenClean) | `src/main/services/startupCleanup.ts:44` | yes |
| C1 waiting and unread chats are not passed, so they are trashed | `src/main/services/startupCleanup.ts:31` | yes |
| C2 the once-per-launch flag is never set, so a second call cleans again | `src/main/services/startupCleanup.ts:26` | yes |
