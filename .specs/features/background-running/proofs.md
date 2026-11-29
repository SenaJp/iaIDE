# background-running proofs

**Result**: 2 pass, 0 fail; mutations 3 killed, 0 not; full suite 673 pass

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `npx vitest run tests/chat-cards.test.ts -t "BGR-01"` | pass |
| C2 | `npx vitest run tests/chat-cards.test.ts -t "BGR-02"` | pass |
| Build | `npm run typecheck` | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C1 - `inFlight` ignora segundo plano | `src/shared/chats.ts` (`inFlight`) | yes |
| C2 - `liveLabel` volta a "Parado" | `src/shared/waitReason.ts` (`liveLabel`) | yes |
| C2 - texto sem "Rodando" ("N em segundo plano") | `src/shared/waitReason.ts` (`liveLabel`) | yes |
