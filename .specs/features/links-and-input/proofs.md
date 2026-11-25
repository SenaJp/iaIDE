# links-and-input proofs

**HEAD**: 08a8bc3
**Tree**: clean
**Result**: 13 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/links-and-input.test.ts -t "external url schemes"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/links-and-input.test.ts -t "empty url"` | 1 | 1 | pass |
| C3 | `walk - in a Claude tab, ask for a markdown link and a bare URL; both clicks open the browser` | - | - | pass (Walked) |
| C4 | `walk - session detail with a link in Claude's answer, and a decision whose body has a link; each click opens t` | - | - | pass (Walked) |
| C5 | `npx vitest run tests/links-and-input.test.ts -t "window navigation"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/links-and-input.test.ts -t "option c"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/links-and-input.test.ts -t "option meta kept"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/links-and-input.test.ts -t "utf-8 locale"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/links-and-input.test.ts -t "lc_all c"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/links-and-input.test.ts -t "mailto navigation"` | 1 | 1 | pass |
| C11 | `walk - dev window from the worktree, Claude tab and shell tab` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| packaged app allows navigation to any file: URL (C5) | `src/shared/links.ts:24` | yes |
| locale precedence reversed: LANG read before LC_ALL/LC_CTYPE (C9) | `src/main/services/pty.ts:48` | yes |
| Option+C writes the cedilla but xterm still handles the key as Meta (C6) | `src/renderer/src/features/terminal/optionKey.ts:14` | yes |
