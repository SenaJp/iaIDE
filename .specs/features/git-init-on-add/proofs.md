# git-init-on-add proofs

**HEAD**: f41ba55
**Tree**: clean
**Result**: 8 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/projects.test.ts -t "creates the repository and adds the project"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/projects.test.ts -t "refuses to create a repository in the home folder"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/projects.test.ts -t "refuses the filesystem root"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/projects.test.ts -t "a missing folder still fails"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/projects.test.ts -t "refuses the home folder through a symlink"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/projects.test.ts -t "refuses the home folder spelled in another letter case"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| home-folder refusal dropped (only / refused) - snippet moved to the dev+inode check after aab5d0e | `src/main/services/git.ts:42` | yes |
| chosen folder not normalised (trailing slash slips past the home check) | `src/main/services/git.ts:41` | yes |
| every git error (not only 'not a git repository') runs git init | `src/main/services/git.ts:161` | yes |
