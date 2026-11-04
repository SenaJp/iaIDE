# env-editor proofs

**HEAD**: b8865a6
**Tree**: clean
**Result**: 38 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `walk - inspector hidden, click "Variáveis de ambiente": panel opens, selected tab reads "Variáveis"` | - | - | pass (Walked) |
| C2 | `npx vitest run tests/env-service.test.ts tests/env.test.ts -t "lists only env files|accepts .env and .env.<nam` | 3 | 3 | pass |
| C3 | `npx vitest run tests/env-service.test.ts -t "refuses unknown roots"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/env-service.test.ts -t "refuses bad names"` | 1 | 1 | pass |
| C5 | `walk - worktree with no .env* files: empty state text and "Criar arquivo" button` | - | - | pass (Walked) |
| C6 | `npx vitest run tests/env.test.ts -t "masked label hides length"` | 1 | 1 | pass |
| C7 | `walk - click the eye of the first row: input with the real value; click again: dots` | - | - | pass (Walked) |
| C8 | `walk - click "Mostrar todos": no masked row left, label "Ocultar todos"; click it: every row masked` | - | - | pass (Walked) |
| C9 | `npx vitest run tests/env.test.ts -t "new row starts revealed"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/env.test.ts -t "reveal follows removal"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/env.test.ts -t "reads values like dotenv"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/env.test.ts -t "untouched file round-trips byte for byte|text mode keeps line endings"` | 2 | 2 | pass |
| C13 | `npx vitest run tests/env.test.ts -t "edits only the changed line"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/env.test.ts -t "quotes unsafe values so they read back unchanged"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/env.test.ts -t "adds before the trailing newline"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/env.test.ts -t "invalid name blocks save"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/env.test.ts -t "duplicates warn only"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/env-service.test.ts -t "refuses to save over outside edits"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/env-service.test.ts -t "save keeps mode and leaves no temp file"` | 1 | 1 | pass |
| C20 | `npx vitest run tests/env-service.test.ts -t "writes through a symlink"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/env-service.test.ts -t "rejects files over 256 KB"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/env.test.ts -t "unclosed quote stays untouched"` | 1 | 1 | pass |
| C23 | `walk - edit a value, click another file tab: native confirm "Descartar alterações?"; Cancelar keeps the edit` | - | - | pass (Walked) |
| C24 | `walk - edit a value, open "Conversas", back to "Variáveis": edit still there, "Salvar" enabled` | - | - | pass (Walked) |
| C25 | `walk - click "Texto": textarea holds # Banco and the real values` | - | - | pass (Walked) |
| C26 | `walk - in Texto append FROM_TEXT=1, click "Tabela": row FROM_TEXT present` | - | - | pass (Walked) |
| C27 | `npx vitest run tests/env-service.test.ts -t "creates with mode 600"` | 1 | 1 | pass |
| C28 | `npx vitest run tests/env-service.test.ts -t "create never overwrites"` | 1 | 1 | pass |
| C29 | `npx vitest run tests/env-service.test.ts -t "offers what main has and the worktree lacks"` | 1 | 1 | pass |
| C30 | `npx vitest run tests/env-service.test.ts -t "copies the same content"` | 1 | 1 | pass |
| C31 | `npx vitest run tests/env-service.test.ts -t "copy never overwrites"` | 1 | 1 | pass |
| C32 | `npx vitest run tests/env-service.test.ts -t "main worktree gets no copy offer"` | 1 | 1 | pass |
| C33 | `walk - open the committed .env.example: the warning text is on screen; .env (ignored) shows none` | - | - | pass (Walked) |
| C35 | `walk - "Adicionar variável": the new row shows an editable value field, the others stay masked` | - | - | pass (Walked) |
| C36 | `walk - reveal row 3, remove row 1: the row formerly 3 is still revealed, the rest masked` | - | - | pass (Walked) |
| C34 | `npx vitest run tests/env-service.test.ts -t "unreadable folder or failing git degrade"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C11 inline comment starts at any # instead of only after whitespace | `src/shared/env.ts:83` | yes |
| C14 value with # written bare instead of quoted | `src/shared/env.ts:105` | yes |
| C21 write limit counts UTF-16 chars instead of bytes | `src/main/services/envFiles.ts:67` | yes |
