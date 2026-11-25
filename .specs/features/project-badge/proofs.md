# project-badge proofs

**HEAD**: ef9ab22
**Tree**: clean
**Result**: 22 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/project-badge.test.ts -t "colored plate is a lighter-on-top gradient of the color"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/project-badge.test.ts -t "neutral plate without color"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/project-badge.test.ts -t "text contrast on every preset and theme"` | 1 | 1 | pass |
| C4 | `walk - nenhuma linha de projeto mostra o quadradinho; o lado esquerdo é o emoji ou vazio` | - | - | pass (Walked) |
| C5 | `walk - escolher Vermelho pelo popover e Azul pelo menu de contexto: a placa muda sem recarregar` | - | - | pass (Walked) |
| C6 | `npx vitest run tests/project-badge.test.ts -t "emoji grid has 32 distinct emojis"` | 1 | 1 | pass |
| C7 | `walk - clicar 🚀 na grade: aparece antes do nome, popover fecha, projects:list traz emoji: "🚀"` | - | - | pass (Walked) |
| C8 | `npx vitest run tests/project-badge.test.ts -t "normalizeEmoji keeps the first emoji grapheme"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/project-badge.test.ts -t "normalizeEmoji refuses text"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/project-badge-service.test.ts -t "clears the emoji"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/project-badge-service.test.ts -t "emoji persists in the database"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/project-badge-service.test.ts -t "refuses a non-emoji and keeps the previous"` | 1 | 1 | pass |
| C13 | `walk - projeto com nome de 60 caracteres: reticências, botões visíveis dentro da placa` | - | - | pass (Walked) |
| C14 | `walk - abrir "Aparência", Escape: fecha sem mudar; abrir, clicar fora: fecha sem mudar` | - | - | pass (Walked) |
| C15 | `npx vitest run tests/project-badge.test.ts -t "normalizeEmoji rejects text-presentation symbols without FE0F"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/project-badge.test.ts -t "plate keeps a visible step on every color, including the theme ` | 1 | 1 | pass |
| C17 | `npx vitest run tests/project-badge.test.ts -t "plate text keeps the project hue"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/project-badge.test.ts -t "pending counter contrast on every preset and theme"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/project-badge-save.test.ts -t "a refused emoji returns main message and shows the previou` | 1 | 1 | pass |
| C20 | `walk - mouse real (sendInputEvent) sobre "iaIDE": linha em :hover, filter: none; clique no espaço abriu o popo` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C1 - gradient stops sorted darker on top | `src/shared/projectBadge.ts:103` | yes |
| C8 - main stores the raw text instead of its first emoji grapheme | `src/main/services/git.ts:115` | yes |
| C3 - plate text is the theme's grey ink, not a shade of the project color | `src/shared/projectBadge.ts:122` | yes |
