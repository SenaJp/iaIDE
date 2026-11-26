# New Chat Picker screens

**Verifier**: independent sub-agent (author != verifier)
**Round**: 2

| Screen | Compared with | Verdict | Finding |
| --- | --- | --- | --- |
| `captures/sidebar-projetos.running.png` | `captures/sidebar-projetos.png` | matches | round 2: the one differing row (project row plate) is now an approved difference (AD-001); no row differs |

Pictures: my own. Built app at `HEAD` 0deee0e (`npm run build` on a clean tree, then `npx electron-vite preview`
with `ELECTRON_RENDERER_URL` unset), fresh `IAIDE_USER_DATA`, a copy of the author's driver and new scratch repos
(`Alfa` on `feat` after a commit on `main`, `Beta` on `main`, `Solo` on `trunk`). Walked as the `**Walked:**` line
says: three projects added, `sidebarRunningOnly: true` and reload, window 1386x920, sidebar widened to 386 css px with
the separator's ArrowRight steps, real mouse click on `+`, native menu stubbed to pick by label. Picture taken at
386x503 css px, dpr 1 (the capture's 772x1006 at 2x), from the "Projetos" header down, right after picking `Alfa`,
mouse moved away. It came out byte-identical to the author's picture and was saved over it.

Walk log (mine): header buttons in order `Mostrar todos os chats`, `Novo chat em um projeto`, `Adicionar projeto`;
menu `["Alfa","Beta","Solo"]`; dismiss opened nothing; `Alfa` created `main (temp)` under Alfa and opened a terminal
there, Alfa's principal still on `feat`; `Alfa` again reused it; `Beta` opened in the principal; `Solo` showed
"Solo não tem branch main/master".

Sample data (project names, pin, color swatch, counts, chat titles, chat states `Rodando`/`Parado`, the `Bash`
terminal label that only a running terminal shows, times) differs by design and is not judged.

Round 2 (independent sub-agent, `HEAD` 7f7dd08): re-judged only the row that read `differs`. Product code since round 1
(`git diff 0deee0e..HEAD --stat`) changed only `src/main/services/git.ts` (`git worktree prune` before picking the folder),
so nothing that draws the sidebar moved; the picture was still retaken, as round 2 asks. Same walk as round 1: fresh
`IAIDE_USER_DATA` and fresh scratch repos `Alfa`/`Beta`/`Solo` under `scratchpad/screens2/walk`, the round-1 driver,
`npx electron-vite preview` with `ELECTRON_RENDERER_URL` unset, window 1386x920, sidebar 386 css px, real click on `+`,
menu picked by label. Picture 386x503 css px at dpr 1, right after picking `Alfa`, saved over the round-1 picture. It is
visually the same as round 1 (285 of ~776k decoded bytes differ: anti-aliasing). Walk log matched round 1: header order
`Mostrar todos os chats`, `Novo chat em um projeto`, `Adicionar projeto`; menu `["Alfa","Beta","Solo"]`; dismiss opened
nothing; `Alfa` created `main (temp)` and kept the principal on `feat`; `Alfa` again reused it; `Beta` opened in the
principal; `Solo` showed "Solo não tem branch main/master".

### `captures/sidebar-projetos.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header row: `Projetos` in small faint type on the left, icon buttons grouped on the right, same line | same | |
| header: eye button ON - teal eye on a raised square background | same | note: square is ~24 css px in the picture vs ~26 in the capture |
| header: new `+` "Novo chat em um projeto" right after the eye and before "Adicionar projeto" (NC-01, the addition the spec asks for) | same | plain muted `+`, same size and weight as its neighbours, no background, no overlap |
| header: folder-plus "Adicionar projeto" last, at the right edge | same | note: the group ends ~6 css px further right than the capture's |
| project row: chevron (expanded) on the left, color slot, name in semibold, count, then "Nova demanda" (branch-plus) and `+` "Novo chat" on the right | same | |
| project row: drawn flat on the panel, no background or border | same | round 2: still a raised plate (rounded box, border, gradient, highlight, shadow, neutral tone), exactly what `## Differences from the source` now lists for this row ("Project row as a raised plate ... from `project-badge`", `y - AD-001`). Round 1: differs, the table listed nothing then |
| worktree row: indented under the project, left accent bar, branch name in medium weight, faint tag (`principal` / `temporária`), monospace branch line below, chat count right-aligned | same | |
| worktree row in view: highlighted raised background, rounded, full width of the list | same | |
| chat card: indented under the worktree, rounded bordered card, left state bar, title, state line below, time right-aligned | same | |
| below the list: empty panel down to the bottom of the crop | same | |
| panel right edge: sidebar border at the right | same | note: the capture also shows a few px outside the border; the picture's crop ends at the aside |
| render: nothing overlapping, cut off or scrolled away; header and list readable | same | |
