# project-pin proofs

**HEAD**: 0c86934
**Tree**: clean
**Result**: 18 pass, 0 fail; mutations 3 killed, 0 not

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
| C10 | `walk - hover "Fixar no topo" on charlie and bravo moves them to the top; menu "Desafixar" on bravo and hover "` | - | - | pass (Walked) |
| C11 | `npx vitest run tests/projects.test.ts -t "pin survives reopening"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/projects.test.ts -t "migrates an old database"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/project-pin.test.ts -t "reloads when saving fails"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/projects.test.ts -t "unknown id changes nothing"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/project-pin.test.ts -t "accented names sort next to their letter"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/project-pin.test.ts -t "the pin control asks for the opposite state"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C4 optimistic pin stores a constant time, so the last pinned is not first | `src/renderer/src/features/sidebar/projectPin.ts:19` | yes |
| C16 (was C6 in Sidebar.tsx) menu Desafixar pins again instead of unpinning - re-pointed: the rule moved from Sidebar.tsx `!pinned` into pinTarget | `src/renderer/src/features/sidebar/projectPin.ts:14` | yes |
| C14 setPinned writes every project, not only the id given | `src/main/services/git.ts:110` | yes |
