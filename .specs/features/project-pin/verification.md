# Project Pin verification

**Verdict**: FAIL
**Mutations**: 3 - probed C4, C6, C14
**Proofs**: `proofs.md` at 08978c0
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| The optimistic pin can store any time and C4 stays green: "last pinned first" is not held in the renderer state the sidebar shows until the next reload | mutation `pinnedAt: pinned ? deps.now() : null -> pinned ? 1 : null` (`src/renderer/src/features/sidebar/projectPin.ts:14`) not killed; `tests/project-pin.test.ts:63` pins c then b out of [a, b, c], and the expected `['b', 'c', 'a']` is also the alphabetical order of the tie, and no test asserts the store's `pinnedAt` | in C4 pin in alphabetical order (e.g. a then b, expect `['b', 'a', 'c']`) and assert that the store's `pinnedAt` is `now()` || `83fa962` - C4 (pins a, then b in name order: b, a, c; store `pinnedAt` is now()) |
| "Desafixar" in the project menu is not proven at any level: the menu choice can pin again and nothing fails | mutation `choice === 'pin') setProjectPinned(project, !pinned) -> (project, true)` (`src/renderer/src/features/sidebar/Sidebar.tsx:151`) not killed; C6 only tests `pinProject`, and the C10 walk covers only the hover button, so PIN-03/PIN-04's "no menu" path has no unit test and no walk | move the menu-choice dispatch into a pure helper with a unit test, or add a walk step to C10 that pins and unpins through the context menu || `83fa962` - C16 (`pinTarget`, used by menu and hover; mutation re-pointed there) and C10 walk (menu Desafixar on bravo, menu Fixar no topo on alpha) |
| The order of unpinned projects changes from today's for accented names, and no criterion says so: the spec keeps "Alfabética sem diferenciar maiúsculas, como hoje" | own example: `[zeta, Ábaco, beta, Écho, delta]`. The old sidebar order (`ORDER BY name COLLATE NOCASE`, `src/main/services/git.ts:74`) is `beta, delta, zeta, Ábaco, Écho`. `sortProjects` (`src/shared/projects.ts:10`, `localeCompare(..., { sensitivity: 'base' })`) gives `Ábaco, beta, delta, Écho, zeta`. It also treats names that differ only by accent as equal, and the result depends on the runtime locale | confirm the new accent-aware order with the user and append a criterion and check for it (new ID), or compare the way `COLLATE NOCASE` does || `83fa962` - PIN-10 / C15 (user chose "Acento junto da letra"; `pt-BR` fixed locale, tie-break for accent/case-only names) |
