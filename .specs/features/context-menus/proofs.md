# context-menus proofs

**HEAD**: 4922ec8
**Tree**: clean
**Result**: 29 pass, 0 fail; mutations 1 killed, 2 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/menus.test.ts -t "terminal menu order"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/menus.test.ts -t "copy needs a selection"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/menus.test.ts -t "interrupt needs a live process"` | 1 | 1 | pass |
| C4 | `walk - shell tab, select text, right-click › Copiar, clipboard holds the selection` | - | - | pass (Walked) |
| C5 | `walk - right-click › Colar, the clipboard text appears at the prompt` | - | - | pass (Walked) |
| C6 | `walk - run sleep 30, right-click › Interromper (Ctrl+C), the prompt returns with ^C` | - | - | pass (Walked) |
| C7 | `walk - right-click › Limpar, the buffer has no previous lines` | - | - | pass (Walked) |
| C8 | `npx vitest run tests/menus.test.ts -t "project menu items"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/menus.test.ts -t "project color is checked"` | 1 | 1 | pass |
| C10 | `walk - right-click project › Remover do IAide…, native confirm shows; Cancelar keeps the project` | - | - | pass (Walked) |
| C11 | `npx vitest run tests/menus.test.ts -t "worktree menu items"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/menus.test.ts -t "worktree menu enablement"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/menus.test.ts -t "worktree menu enablement"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/menus.test.ts -t "worktree menu enablement"` | 1 | 1 | pass |
| C15 | `walk - right-click a non-main worktree › Remover worktree…, dialog "Remover worktree" shows` | - | - | pass (Walked) |
| C16 | `npx vitest run tests/menus.test.ts -t "tab menu items"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/menus.test.ts -t "tab session items"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/menus.test.ts -t "restart plan"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/menus.test.ts -t "tab close enablement"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/menus.test.ts -t "chat menu without rename"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/menus.test.ts -t "sidebar chat menu"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/menus.test.ts -t "decision menu"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/menus.test.ts -t "timeline assistant menu"` | 1 | 1 | pass |
| C24 | `npx vitest run tests/menus.test.ts -t "timeline other menu"` | 1 | 1 | pass |
| C25 | `walk - right-click an assistant message › Copiar texto, clipboard holds its full markdown` | - | - | pass (Walked) |
| C26 | `npx vitest run tests/menu-template.test.ts -t "dismiss resolves null"` | 1 | 1 | pass |
| C27 | `npx vitest run tests/menu-template.test.ts -t "submenu click resolves its id"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C13 Fechar terminais disabled on a worktree with exactly one terminal | `src/shared/menus.ts:78` | no |
| C20 session rows and live cards show Renomear (wiring in openChatMenu) | `src/renderer/src/features/sessions/sessionMenu.ts:68` | no |
| C27 close callback before the click resolves null instead of the picked id | `src/main/services/menu.ts:24` | yes |
