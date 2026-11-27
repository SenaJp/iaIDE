# waiting-reason proofs

**HEAD**: 69b84ad
**Tree**: clean
**Result**: 26 pass, 3 fail; mutations 0 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/waiting-reason.test.ts -t "C1 approval word"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/waiting-reason.test.ts -t "C2 trailing question"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/waiting-reason.test.ts -t "C3 plain text"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/waiting-reason.test.ts -t "C4 code fence"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/waiting-reason.test.ts -t "C5 approval subject"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/waiting-reason.test.ts -t "C6 prompt clears"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/waiting-reason.test.ts -t "C7 subagent after Stop"` | 2 | 2 | pass |
| C8 | `npx vitest run tests/waiting-reason.test.ts -t "C8 subagent inside turn"` | 0 | 0 | **no test ran** |
| C9 | `npx vitest run tests/waiting-reason.test.ts -t "C9 background ids"` | 0 | 0 | **no test ran** |
| C10 | `npx vitest run tests/waiting-reason.test.ts -t "C10 SubagentStop drops id"` | 0 | 0 | **no test ran** |
| C11 | `npx vitest run tests/waiting-reason.test.ts -t "C11 prompt keeps background"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/waiting-reason.test.ts -t "C12 approval labels"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/waiting-reason.test.ts -t "C13 answer label"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/waiting-reason.test.ts -t "C14 AskUserQuestion label"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/waiting-reason.test.ts -t "C15 ExitPlanMode label"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/waiting-reason.test.ts -t "C16 permission label"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/waiting-reason.test.ts -t "C17 other notification"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/waiting-reason.test.ts -t "C18 background suffix"` | 1 | 1 | pass |
| C19 | `walk - com o Claude pedindo "Aprova o spec?" a linha da worktree, o card "Em andamento" da visão geral e o det` | - | - | pass (Walked) |
| C20 | `npx vitest run tests/waiting-reason.test.ts -t "C20 tones"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/waiting-reason.test.ts -t "C21 Stop with wait notifies"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/waiting-reason.test.ts -t "C22 approval bodies"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/waiting-reason.test.ts -t "C23 answer body"` | 1 | 1 | pass |
| C24 | `npx vitest run tests/waiting-reason.test.ts -t "C24 plain Stop silent"` | 1 | 1 | pass |
| C25 | `npx vitest run tests/waiting-reason.test.ts -t "C25 no message"` | 1 | 1 | pass |
| C27 | `npx vitest run tests/waiting-reason.test.ts -t "C27 task notification keeps the wait"` | 2 | 2 | pass |
| C26 | `npx vitest run tests/waiting-reason.test.ts -t "C26 bad background"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
