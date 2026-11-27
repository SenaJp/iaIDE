# Waiting Reason verification

**Verdict**: FAIL
**Mutations**: 3 - probed C21, C27, C8 (1 killed, 2 not)
**Proofs**: `proofs.md` at 03248bd (29 pass, 0 fail; code identical to 4c2793b)
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| A text wait can stop notifying and no test fails: the only thing that hands the Stop's `wait` to the notification is the main-process wiring, and C21 calls `attentionKind`/`attentionBody` directly | mutation `attentionKind(..., status.wait)` -> `attentionKind(...)` in `src/main/index.ts:269` not killed by C21 | move the "event + status -> kind/body" decision into a pure function in `src/shared/attention.ts` that `index.ts` calls, and have C21 feed it the status `nextStatus` returns for `Stop` "Aprova as tasks?" (or assert it through `HookBridge`'s `onEvent`) |  `c40ed14` (+ WR-29, C29) |
| WR-27 says the woken prompt *starts with* the marker, but no test pins the anchor, so a user's own answer that mentions the marker would not clear the wait | mutation `WOKEN = /^\s*(<task-notification>\|` -> `/(<task-notification>\|` in `src/main/services/hookBridge.ts:110` not killed by C27. With the mutation: `UserPromptSubmit`, `Stop` "Aprova o spec?", `UserPromptSubmit` prompt "sim, aprovado. O que era aquele <task-notification>?", `Stop` "Era o fim do subagente." stays `waiting` / `spec` | add to C27 a user prompt that contains `<task-notification>` (or `Another Claude session sent a message:`) after other text and assert the next plain `Stop` is `idle` |  `b3a60d1` |
| WR-02 ignores "emoji depois dele", but an emoji with a skin-tone modifier, a flag or a keycap after the `?` turns the question into no wait | `src/shared/waitReason.ts:20` - `TRAILER` only strips `\p{Extended_Pictographic}`, VS16 and ZWJ. `textWait('Fiz.\n\nQual prefere? 👍🏽')`, `textWait('Fiz.\n\nQual prefere? 🇧🇷')`, `textWait('Fiz.\n\nQual prefere? 1️⃣')` all return `null`; expected `{ kind: 'answer' }`. C2 only tries 🤔 | include `\p{Emoji_Modifier}`, `\p{Regional_Indicator}`, U+20E3 (and `\p{Emoji_Component}` generally) in `TRAILER`; add these three inputs to C2 |  `a5de104` |
| Background ids outlive the claude process: after the session ends and is resumed, the chat shows tasks running that died with the process (and the old `turn.asked` survives too) | `src/main/services/hookBridge.ts:95-99` (`backgroundAfter` keeps `prev` on `SessionEnd`/`SessionStart`) and the `turns` map is never reset. `UserPromptSubmit`, `Stop` "Feito." with `background_tasks: [{id:'a1',status:'running'}]`, `SessionEnd`, `SessionStart` (source `resume`) -> `liveLabel` "Parado · 1 em segundo plano". Same chain with `Stop` "Aprova o spec?" then a woken prompt and `Stop` "ok" after the resume -> `waiting` / `spec` | new criterion: `SessionEnd` (and `SessionStart` other than `compact`) clears `background` and the turn's `asked`; add a check |  `4ab210f` (WR-28, C28) |
| Spec gap in WR-05 (code follows its letter): a turn that reports the spec approved and asks to go on to the tasks shows "Aprovar spec", the exact thing the user wants to read right | `src/shared/waitReason.ts:29-34` - `textWait('Spec aprovado.\n\nSpec aprovado. Posso seguir para as tasks?')` and `textWait('O spec foi aprovado. Escrevo as tasks agora?')` return `{ kind: 'spec' }` | product decision for the user; e.g. a new criterion that a subject word next to a reported approval ("spec aprovado") does not pick the subject, or the subject comes from the sentence that carries the request; add a check with these inputs |  `7bf3eee` (WR-05 amended: the asking sentence picks the subject) |

## Probed

- Mutation `turn.ended` dropped from the after-Stop subagent guard (`hookBridge.ts:126`): killed by C8.
- Own examples that held: question line ending in `✅`; a 200k-line message and 50k unmatched fences (`textWait` < 2 ms); a permission `Notification` inside a woken turn shows "Permissão · Bash"; a woken prompt with leading spaces still counts as woken; a user prompt mentioning `<task-notification>` mid-text clears the wait at HEAD.
- Mutation C21 retargeted by the author after the fix: the wiring it mutated moved from `src/main/index.ts` into `attentionOf` (`src/shared/attention.ts`); same meaning, the Stop's wait never reaches the announcement.
- Note, not a finding: every woken turn that restores an unanswered wait is a `Stop` with `wait`, so `attentionKind` fires the toast/sound/Dock again each time a background task finishes. WR-21 reads as allowing it; worth a word with the user if it proves noisy.
