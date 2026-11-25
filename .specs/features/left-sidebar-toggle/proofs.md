# left-sidebar-toggle proofs

**HEAD**: 0758ea2
**Tree**: clean
**Result**: 11 pass, 0 fail; mutations 0 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `walk - click "Esconder barra lateral": sidebar gone, main view starts at the window's left edge` | - | - | pass (Walked) |
| C2 | `walk - sidebar hidden on Visão geral, Preferências and a worktree: the button sits right of the traffic lights` | - | - | pass (Walked) |
| C3 | `walk - click "Mostrar barra lateral": sidebar visible again` | - | - | pass (Walked) |
| C4 | `npx vitest run tests/shortcuts.test.ts -t "cmd b toggles the sidebar"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/shortcuts.test.ts -t "other combinations do not toggle"` | 1 | 1 | pass |
| C6 | `walk - sidebar hidden: the worktree title and the Preferências title start right of the show button` | - | - | pass (Walked) |
| C7 | `npx vitest run tests/shortcuts.test.ts -t "sidebar visible by default and saved state kept"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/shortcuts.test.ts -t "sidebar visible by default and saved state kept"` | 1 | 1 | pass |
| C9 | `walk - click into a terminal, press ⌘B: sidebar toggles` | - | - | pass (Walked) |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
