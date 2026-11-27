# SubagentStop Idle Tasks

**Status**: Done
**Mutations**: 2
**Build**: `npm run typecheck`

## Tasks

- [x] T1 - `SubagentStop` muda nada em `HookBridge` (`changesNothing`, antes `isIdleReminder`) e sai do case `running`. Testes em `tests/hook-bridge.test.ts`. Covers C1, C2.

## Checks

| Check | Criterion | Proof |
| ----- | --------- | ----- |
| C1 | SSI-01 | `npx vitest run tests/hook-bridge.test.ts -t "SubagentStop keeps the previous state"` |
| C2 | SSI-02 | `npx vitest run tests/hook-bridge.test.ts -t "SubagentStop after a Stop keeps the turn finished and unread"` |
