# Scheduled Tasks verification

**Verdict**: FAIL
**Mutations**: 3 - probed C14, C9/C40, C35 (all killed; see `proofs.md` `## Mutations`)
**Proofs**: `proofs.md` at 185cca9
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| TSK-03/TSK-04 count UTF-16 code units, not characters: a name of 60 emoji, of 31 emoji, or of 59 letters + 1 emoji is refused with "Nome deve ter de 1 a 60 caracteres"; a prompt of 20000 emoji is refused with "Prompt deve ter de 1 a 20000 caracteres" | own throwaway examples at HEAD (4 of 4 failed); `src/shared/tasks.ts:76-78` uses `.length` | count code points (`[...s].length`) for both limits; add `'📊'.repeat(60)` passes / `'📊'.repeat(61)` refused to C3 (and the 20000 analogue to C4) | |
| C33 does not hold "retomando-a se já terminou": its proof only checks `chatDestination` (task screen vs worktree); the resume branch (`if (!c.ptyId) openTerminal(c.cwd, 'resume', ...)` in `sessionMenu.ts` `openChat`) is proven by no check | `tests/scheduled-tasks.test.ts:173-186` - only `{kind:'task'}` / `{kind:'worktree'}` asserted | move the tab-or-resume decision into `src/shared/tasks.ts` and assert an ended run resolves to resume and a live one to its tab, or add the step to a walk check | |
| C15 says "`running` ou `waiting` ... com `idle` abre", but the test drives an abstract `busy` set; the status mapping `state === 'running' \|\| state === 'waiting'` lives only in `src/main/index.ts` (no tests per the matrix) - replacing `waiting` with `idle` there leaves every proof green | `tests/scheduler-service.test.ts:142-158` (`h.busy.add(...)`), `src/main/index.ts` `isBusy` | extract `isBusyState(state: LiveState)` to `src/shared/tasks.ts`, use it in `index.ts`, and assert it over `running`, `waiting`, `idle`, `exited` | |
| C36 is recorded `pass (Walked)` but the `**Walked:**` line says the native confirm text and Cancel were not seen; the message exists only in `src/main/index.ts` `tasks:delete` (it matches the spec by reading) | `tasks.md` `**Walked:**` line: "C36's text and Cancel were not seen in the walk"; `proofs.md` C36 row | extract `deleteConfirmMessage(name)` to shared with a unit test of the exact text, or have the user walk it and log it | |
| TSK-15, TSK-20, TSK-21 notifications are silently dropped when the global "notificações" preference is off; the spec states them unconditionally (the skip notice then leaves no trace at all) | `src/main/index.ts` scheduler `notify` dep: `if (!n.enabled) return` | decide: always show task notifications, or append a criterion that they follow the notifications preference | |
| A "Uma vez" task that already fired (paused, "segue na lista") can no longer be saved with any edit - rename, toggle "Rodar sem pedir permissão" - because validation refuses its past instant with "Agenda inválida" | `src/main/services/taskStore.ts:65` validates every save with `now`; `src/shared/tasks.ts:89` `s.at > now` | append a criterion: the past-instant rule applies only when the schedule is new or changed; validate with the previous schedule in `save` and test a rename of a fired once task | |

Probed and holding: mutations on catch-up rearm (C14), the strictly-after bound of `nextRunAt` (C9/C40) and reactivation rearm (C35) were all killed; own examples "4 runs → 3 shown + Ver todas" (TSK-31) and "once missed while closed fires once on start and pauses, weekly with no marked day passed does not fire" (TSK-14/16) passed. Capture: the "Tarefas" header matches the "Projetos" header style (small faint text, icons right); the chevron is the approved AD-002 departure; no label or control contradicts the spec. C29 is the screens sub-agent's row.
