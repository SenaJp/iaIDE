# New Chat Picker verification

**Verdict**: FAIL
**Mutations**: 3 - probed C10, C8, C6 (0 killed, 3 survived)
**Proofs**: `proofs.md` at 1042708 (read at HEAD 0deee0e, docs-only on top)
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| F1 (Major) NC-08: no test makes `main` win over `master` when both exist locally. Every repo in `main branch chat` has `main` and no `master`, so the order of the two `has(...)` calls in `mainBranchPath` is not held by any test. A chat could open on `master` while every check stays green | mutation `git.ts:265` `hasMain` -> `hasMain && !hasMaster` (master wins when both exist): not killed (`tests/worktrees.test.ts -t "main branch chat"`, 9 tests) | Add a C8 case: a repo with local `main` and `master`, no `origin/HEAD`, principal on `feat` -> the created worktree is on `main`. Also add an only-`master` case (principal on `master` -> returns the repo) | 65c6986 |
| F2 (Minor) NC-10 / edge case 4: the `fs.existsSync(dir)` guard in `mainBranchPath` is untested. C10 uses a folder that holds a file, which `git worktree add` refuses by itself, and git's own message (`'<dir>' already exists`) contains `dir`, so `rejects.toThrow(dir)` passes without the guard. An empty folder already on disk is the case only the guard catches: without it git silently makes the worktree inside the user's folder, against the edge case | mutation `git.ts:268-270` guard removed: not killed (`tests/worktrees.test.ts -t "main branch chat refuses an existing folder"`); own example at HEAD: empty `<wt-data>/demo/main` -> rejects, folder kept, 1 worktree (holds only because of the guard) | Make C10 use an empty folder (or add a second case with one), and assert the app's message `Diretório já existe: <dir>` rather than just `dir` | 65c6986 |
| F3 (Minor) NC-06: "branch com / trocado por -" has no test. Every principal branch in the tests is `main` or `develop`, so dropping the replace (nested `<root>/<proj>/release/2026`) stays green | mutation `git.ts:269` `branch.replace(/\//g, '-')` -> `branch`: not killed (`tests/worktrees.test.ts -t "main branch chat"`); own example at HEAD: `origin/HEAD` -> `release/2026` gives `<wt-data>/clone/release-2026`, branch `release/2026`, title `release/2026` (correct today) | Add a C6/C8 case with `origin/HEAD` -> `release/2026` and assert the folder `<root>/clone/release-2026` and the title `release/2026` | 65c6986 |
| F4 (Minor, spec gap) NC-05/NC-04: a worktree on the principal branch whose folder was deleted outside git (`prunable`) is still returned by `mainBranchPath`. The click then ends in "Diretório não existe: <path>" (`pty.ts:86`), and the button can never open a main-branch chat in that project until someone runs `git worktree prune` | own example at HEAD: principal on `feat`, `git worktree add other main`, `rm -rf other` -> `mainBranchPath` returns `<tmp>/other`, `fs.existsSync` false | Ask the user. If wanted, append a criterion (e.g. NC-13: a worktree on the principal branch whose folder is gone is pruned/skipped and NC-06 applies) with a check: run `git worktree prune` before `list`, or skip entries with `prunable` | 97b69a5 (user: "Limpar e recriar (Recomendado)" → NC-13, C18) |

## Mutations injected

| Mutation | Location | Killed |
| --- | --- | --- |
| NC-10: drop the folder-exists guard (git alone decides) | `src/main/services/git.ts:268` | no |
| NC-08: master beats main when both exist locally | `src/main/services/git.ts:265` | no |
| NC-06: keep / in the folder name (nested dirs) | `src/main/services/git.ts:268` | no |

Control (not owed, not in `mutations.json`): `defaultBranchFrom(originHead, ...)` -> `defaultBranchFrom(null, ...)` is killed by C8, so the `main branch chat` proofs can fail.

## Probed and holding

- Own examples at HEAD (throwaway test, deleted): only `master` with the principal on it -> returns the repo; principal on detached HEAD, no worktree on `main` -> creates `<root>/demo/main`; `origin/HEAD` with a slash -> `release-2026` folder (see F3). A dangling `origin/HEAD` (the remote branch deleted) rejects with git's `fatal: invalid reference: main`, so no chat opens (NC-10). It leaves an empty `<root>/<project>` folder behind, which does no harm.
- NC-02: `newChatInProject` passes `useStore.getState().projects`, which is not filtered, to `newChatMenu`, so hidden and collapsed projects are listed. C2 holds order and labels with pinned, accent and case.
- NC-07: `mainBranchPath` has no `checkout`. It only runs `rev-parse`, `symbolic-ref`, `worktree list` and `worktree add`. C7 also asserts that the WIP file in the principal survives.
- NC-11: a dismissed `menu:popup` returns `null`, and `choice?.startsWith('project:')` returns before any call. The disabled "Nenhum projeto" (`id: 'none'`) cannot be picked, and the prefix guard would drop it anyway.
- The renderer orchestration (`Sidebar.tsx` `newChatInProject`: reload the worktrees before `openTerminal`, mode `'new'`) has no automated test. That matches the Test Coverage Matrix (components: build + walk), and the walk covers C4, C11 and C12.
- Flaky `npm test` from the Handoff: not reproduced. 12 full runs at 0deee0e (6 serial, 3 concurrent pairs) were all `429 passed | 1 skipped`, and `npm run typecheck` is clean.
