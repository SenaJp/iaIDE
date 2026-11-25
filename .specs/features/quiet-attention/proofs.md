# quiet-attention proofs

**HEAD**: 90ea3ee
**Tree**: clean
**Result**: 15 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/attention.test.ts -t "a finished turn announces nothing"` | 1 | 1 | pass |
| C2 | `walk - Preferências › Notificações: "Quando avisar" lists only the permission/answer toggle; "Sons" lists only` | - | - | pass (Walked) |
| C3 | `npx vitest run tests/attention.test.ts -t "idle reminder announces nothing"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/hook-bridge.test.ts -t "question tools wait for the user"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/hook-bridge.test.ts -t "other tools keep running"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/hook-bridge.test.ts -t "answering the question resumes running"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/quiet-attention.test.ts -t "question shows Aguardando você in amber"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/attention.test.ts -t "question notification texts"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/attention.test.ts -t "question tools announce attention"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/hook-bridge.test.ts -t "idle_prompt keeps a question waiting"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/hook-bridge.test.ts -t "answered question leaves no tool name"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/attention.test.ts -t "badge counts waiting only"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/sounds.test.ts -t "old prefs get the new fields and keep saved values"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C4 - ExitPlanMode dropped from the question tools | `src/shared/attention.ts:11` | yes |
| C12 - every PostToolUse clears the tool name, not only an answered question | `src/main/services/hookBridge.ts:54` | yes |
| C9 - the answer (PostToolUse) of a question announces attention again | `src/shared/attention.ts:123` | yes |
