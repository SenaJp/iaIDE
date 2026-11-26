# Git Init On Add verification

**Verdict**: FAIL
**Mutations**: 3 - probed C2, C3, C4 (2 killed, 1 not)
**Proofs**: `proofs.md` at f4fd813
**Verifier**: independent sub-agent (author != verifier)

## Mutations injected

| Mutation | Location | Killed |
| --- | --- | --- |
| home-folder refusal dropped (only / refused) | `src/main/services/git.ts:31` | yes (C2) |
| chosen folder not normalised (trailing slash slips past the home check) | `src/main/services/git.ts:30` | yes (C3) |
| every git error (not only 'not a git repository') runs git init | `src/main/services/git.ts:150` | no (C4) |

## Own examples (throwaway, fake home under a temp dir, deleted)

- own1: `add(<tmp>/HOME, <tmp>/home)` on case-insensitive APFS - no error, `git init` ran in the fake home (`home/.git` created), project added.
- own2: `add(<tmp>/link, <tmp>/home)` with `link -> home` - no error, `git init` ran in the fake home, project added.
- own3: `add(<tmp>/home/, <tmp>/home)` - refused as specified (holds).

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| GIA-02 home guard is bypassed when the home folder is reached by another spelling: a symlink to it, or different letter case on case-insensitive APFS; `git init` then runs in home | own1 / own2 above: `initRefusal` compares `path.resolve` strings only (`git.ts:30-31`), so `home/.git` was created and the project added | compare the real folders - `fs.realpathSync.native` of both `dir` and `home` (or `stat` dev+ino) - before deciding; add a check that adds the fake home through a symlink and expects the refusal and no `.git` | `aab5d0e` - dev+inode comparison; C5 (symlink) and C6 (letter case) added |
| GIA-03 "only 'not a git repository' becomes `git init`" is held by no test, and C4 does not hold "mostrar o erro do git" | mutation `if (!/not a git repository/...) throw e -> if (false) throw e` not killed; `projects.test.ts` C4 asserts `.rejects.toThrow()` with no message, so any error (even the refusal text) passes. (For a missing folder `git -C <dir> init` fails with the same `cannot change to` error, so the mutant is near-equivalent on this one case - the rule needs a case or a spy that tells them apart) | assert the rejection is git's message (`/cannot change to .*No such file or directory/`) and that `init` is never invoked for that error (e.g. spy on the git runner, or a case where rev-parse fails for a non-"not a git repository" reason) | `aab5d0e` - `git init` runs from the parent so a missing folder would be created by the mutant; C4 asserts git's message and that the folder stays missing; mutation `if (false) throw e` killed |
