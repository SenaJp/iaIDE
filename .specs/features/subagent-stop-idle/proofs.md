# subagent-stop-idle proofs

**Result**: 2 pass, 0 fail; mutations 2 killed, 0 not; full suite 561 pass

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `npx vitest run tests/hook-bridge.test.ts -t "SubagentStop keeps the previous state"` | pass |
| C2 | `npx vitest run tests/hook-bridge.test.ts -t "SubagentStop after a Stop keeps the turn finished and unread"` | pass |
| Build | `npm run typecheck` | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C1 - SubagentStop back to running | `src/main/services/hookBridge.ts:31` | yes |
| C2 - SubagentStop overwrites lastEvent and at | `src/main/services/hookBridge.ts:124` | yes |

## Reproduction

Servidor local recebendo os hooks de `hook-settings.json`, `claude` 2.1.303 interativo num pty, prompt "run git --version":

```
SessionStart → UserPromptSubmit → PreToolUse Bash → PostToolUse Bash → Stop → SubagentStop (+3.6s)
```
