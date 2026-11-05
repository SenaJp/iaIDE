# project-pin proofs

**HEAD**: 5c057ac
**Tree**: clean
**Result**: 16 pass, 0 fail; mutations 0 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/menus.test.ts -t "project pin label"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/menus.test.ts -t "project menu items in order"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/projects.test.ts -t "pins a project with the current time"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/project-pin.test.ts -t "pinning moves the project above unpinned ones"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/projects.test.ts -t "unpins a project"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/project-pin.test.ts -t "unpinning returns the project to name order"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/project-pin.test.ts -t "pinned first newest pin first then by name"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/project-pin.test.ts -t "order edge cases"` | 1 | 1 | pass |
| C9 | `walk - pin one of two projects; only its row shows the pin icon` | - | - | pass (Walked) |
| C10 | `walk - hover an unpinned project, use "Fixar no topo", it moves to the top; use "Desafixar", it returns to nam` | - | - | pass (Walked) |
| C11 | `npx vitest run tests/projects.test.ts -t "pin survives reopening"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/projects.test.ts -t "migrates an old database"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/project-pin.test.ts -t "reloads when saving fails"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/projects.test.ts -t "unknown id changes nothing"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
