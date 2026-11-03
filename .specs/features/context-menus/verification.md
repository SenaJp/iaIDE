# Context Menus verification

**Verdict**: FAIL
**Mutations**: 3 - probed C13, C20, C27
**Proofs**: `proofs.md` at 4922ec8
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| Fechar terminais can be disabled on a worktree with one terminal and no test fails | mutation `o.terminals > 0 -> o.terminals > 1` in `src/shared/menus.ts:78` not killed; `tests/menus.test.ts` "worktree menu enablement" only uses terminals 2 and 0 | assert `closeTerminals` is enabled with `terminals: 1` | d3df7c2 |
| Session rows and live cards can show Renomear… and no test fails: C20 proves the `chatMenu` builder, not the lists that call it | mutation `canRename: !!opts.onRename -> canRename: true` in `src/renderer/src/features/sessions/sessionMenu.ts:68` not killed by "chat menu without rename" | move the `onRename -> canRename` mapping into a pure helper that `openChatMenu` uses (or test `openChatMenu` with `call` mocked) and assert there is no `rename` item without `onRename` | d3df7c2 |
| Sidebar conversation regression: in a worktree nested inside the main checkout (for example `.claude/worktrees/x`, which `git worktree list` returns after main), the ChatList refactor sends Retomar/Ir para a aba, Ver detalhes, Copiar comando para retomar and the delete cleanup to the main checkout. Before, ChatList used its own `path` | own example (throwaway): store worktrees `[/r/app (main), /r/app/.claude/worktrees/feat]`, `openChat` with cwd `/r/app/.claude/worktrees/feat` calls `openTerminal('/r/app', 'resume', 's1')`; `worktreeOf` in `sessionMenu.ts:20` returns the first prefix match, not the longest | pick the longest matching worktree path in `worktreeOf` (or let ChatList pass its worktree path through), and add a test with a nested worktree | d3df7c2 |
| Copiar texto does not copy the full text of a long item (MENU-04 AC 6, C25 "full markdown"): it copies `item.text`, which the parser cuts at 4000 chars with an omitted-chars note | own example (throwaway): `timelineFrom` on a 5000-char assistant text gives a 4024-char text ending in `… (1000 chars omitidos)`; `SessionDetail.tsx` copies `item.text` as is | copy the untruncated text (fetch it from the transcript for the item uuid, or keep the full text alongside the clipped one) and test with a reply over 4000 chars | d3df7c2 |
