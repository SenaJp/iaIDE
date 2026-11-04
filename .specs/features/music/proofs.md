# music proofs

**HEAD**: a69fac1
**Tree**: clean
**Result**: 34 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/music.test.ts -t "categories in order"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/music.test.ts -t "noise category offers brown noise"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/music.test.ts -t "select plays the chosen station"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/music.test.ts -t "view while loading"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/music.test.ts -t "view while playing"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/music.test.ts -t "pause shows paused"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/music.test.ts -t "play resumes the current station"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/music.test.ts -t "idle view shows the category"` | 1 | 1 | pass |
| C9 | `walk - tocar "Box Lofi", abrir Preferências, Visão geral e uma worktree: o som segue e o widget mostra "Tocand` | - | - | pass (Walked) |
| C10 | `walk - widget e lista mostram só ícones, nomes, status e volume; nenhum <video> ou <img> no DOM do widget` | - | - | pass (Walked) |
| C11 | `npx vitest run tests/music.test.ts -t "brown noise needs no network"` | 1 | 1 | pass |
| C30 | `walk - sessão com proxy para 127.0.0.1:9 (sem rede): Groove Salad "Sem conexão"; escolher "Ruído marrom": "Toc` | - | - | pass (Walked) |
| C12 | `npx vitest run tests/music.test.ts -t "brown noise stays in range"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/music.test.ts -t "brown noise is low frequency"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/music.test.ts -t "brown noise loops without a click"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/music.test.ts -t "music defaults"` | 2 | 2 | pass |
| C16 | `npx vitest run tests/music.test.ts -t "clamps volume"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/music.test.ts -t "unknown station falls back"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/music.test.ts -t "older preferences get music defaults"` | 1 | 1 | pass |
| C19 | `walk - tocando, arrastar o volume para 20%: o som abaixa na hora; Preferências salvas têm music.volume 0.2` | - | - | pass (Walked) |
| C20 | `walk - escolher "Drone Zone", volume 20%, fechar e reabrir: widget "Drone Zone · Música", parado, slider em 20` | - | - | pass (Walked) |
| C21 | `npx vitest run tests/music.test.ts -t "disabled player has no view"` | 1 | 1 | pass |
| C22 | `walk - tocando, Preferências › Música › desmarcar "Mostrar o player na barra lateral": widget some e o som par` | - | - | pass (Walked) |
| C23 | `npx vitest run tests/music.test.ts -t "error shows no connection"` | 1 | 1 | pass |
| C24 | `npx vitest run tests/music.test.ts -t "play retries after an error"` | 1 | 1 | pass |
| C25 | `npx vitest run tests/music.test.ts -t "late audio events are ignored"` | 1 | 1 | pass |
| C26 | `npx vitest run tests/music.test.ts -t "csp media-src matches the catalog"` | 1 | 1 | pass |
| C27 | `npx vitest run tests/music.test.ts -t "streams use https"` | 1 | 1 | pass |
| C31 | `npx vitest run tests/music.test.ts -t "renderer sends no referrer"` | 1 | 1 | pass |
| C32 | `walk - ELECTRON_RENDERER_URL=http://localhost:5173, tocar cada uma das 10 rádios: todas "Tocando" e currentTim` | - | - | pass (Walked) |
| C28 | `npx vitest run tests/music.test.ts -t "selecting the playing station keeps playing"` | 1 | 1 | pass |
| C29 | `walk - tocando "Ruído marrom", escolher "Box Lofi": só o lofi soa, o ruído para` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C3 view shows the saved station instead of the one selected | `src/shared/music.ts:110` | yes |
| C28 reselecting the station while it loads restarts it | `src/shared/music.ts:78` | yes |
| C6/C8 pause while idle turns idle into Pausado | `src/shared/music.ts:80` | yes |
