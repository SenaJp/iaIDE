# principal-branch proofs

**HEAD**: 2f8904f
**Tree**: clean
**Result**: 28 pass, 0 fail; mutations 0 killed, 3 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/menus.test.ts -t "principal branch item"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/principal-branch.test.ts -t "automatic label"` | 2 | 2 | pass |
| C3 | `npx vitest run tests/principal-branch-service.test.ts -t "saves a local branch"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/principal-branch-service.test.ts -t "clears the choice"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/principal-branch-service.test.ts -t "refuses a non-local branch"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/principal-branch.test.ts -t "effective principal"` | 3 | 3 | pass |
| C7 | `npx vitest run tests/principal-branch-service.test.ts -t "survives a reopened database"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/principal-branch-service.test.ts -t "detects the principal"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/principal-branch.test.ts -t "worktree on the principal first"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/principal-branch.test.ts -t "root on another branch"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/principal-branch.test.ts -t "row order"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/principal-branch.test.ts -t "missing row for a principal without folder"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/principal-branch.test.ts -t "missing row for a branch not found"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/principal-branch.test.ts -t "no principal"` | 1 | 1 | pass |
| C15 | `walk - on a test repo, choose master, reopen the dialog: field reads master; choose Automática, reopen: Automá` | - | - | pass (Walked) |
| C16 | `walk - on a test repo with root on feat/x, choose master: first row becomes master · principal · Sem pasta abe` | - | - | pass (Walked) |
| C17 | `npx vitest run tests/principal-branch.test.ts -t "confirm text"` | 3 | 3 | pass |
| C18 | `npx vitest run tests/principal-branch.test.ts -t "confirm text with terminals"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/principal-branch-service.test.ts -t "checks out the principal in the root"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/principal-branch-service.test.ts -t "refuses a dirty root"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/principal-branch-service.test.ts -t "surfaces git's error"` | 1 | 1 | pass |
| C20 | `walk - on a test repo, use the button, cancel: git reflog -1 in the root unchanged` | - | - | pass (Walked) |
| C21 | `npx vitest run tests/principal-branch-service.test.ts -t "sweep uses the chosen principal"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/principal-branch-service.test.ts -t "sweep skips a missing principal"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/principal-branch-service.test.ts -t "sweep keeps the principal worktree"` | 1 | 1 | pass |
| C24 | `walk - test repo with root on feat/x and master chosen: hovering the root row shows no trash; its menu has "Re` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| PRB-21 terminal warning bound > 0 -> > 1 (one open terminal not warned) | `src/shared/principalBranch.ts:41` | no |
| PRB-23 dirty-root bound > 0 -> > 1 (one changed file checked out over) | `src/main/services/git.ts:397` | no |
| checkoutPrincipal drops the exists guard (PRB-15: no checkout of a branch not found locally) | `src/main/services/git.ts:394` | no |
