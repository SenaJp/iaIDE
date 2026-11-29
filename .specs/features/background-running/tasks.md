# Background Running Tasks

**Status**: Done
**Mutations**: 2
**Build**: `npm run typecheck`

## Tasks

- [x] T1 - `backgroundOnly` em `src/shared/waitReason.ts`; `liveLabel` mostra "Rodando · N em segundo plano" (tom `run`); `inFlight` e `chatCard` (`src/shared/chats.ts`) contam o caso; `liveForPath` o põe acima de `idle` e a linha da worktree (`Sidebar.tsx`) mostra o texto. Testes em `tests/chat-cards.test.ts`; C18 de `tests/waiting-reason.test.ts` perde o caso "Parado · 1 em segundo plano". Covers C1, C2.

## Checks

| Check | Criterion | Proof |
| ----- | --------- | ----- |
| C1 | BGR-01 | `npx vitest run tests/chat-cards.test.ts -t "BGR-01"` |
| C2 | BGR-02 | `npx vitest run tests/chat-cards.test.ts -t "BGR-02"` |
