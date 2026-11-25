# links-and-input proofs

**HEAD**: 214cc01
**Tree**: clean
**Result**: 11 pass, 0 fail; mutations 0 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/links-and-input.test.ts -t "external url schemes"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/links-and-input.test.ts -t "empty url"` | 1 | 1 | pass |
| C3 | `walk - in a Claude tab, ask for a markdown link and a bare URL; both clicks open the browser` | - | - | pass (Walked) |
| C4 | `walk - session detail with a link in Claude's answer; click opens the browser, the window keeps the detail` | - | - | pass (Walked) |
| C5 | `npx vitest run tests/links-and-input.test.ts -t "window navigation"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/links-and-input.test.ts -t "option c"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/links-and-input.test.ts -t "option meta kept"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/links-and-input.test.ts -t "utf-8 locale"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/links-and-input.test.ts -t "lc_all c"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
