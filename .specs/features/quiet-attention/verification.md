# Quiet Attention verification

**Verdict**: FAIL
**Mutations**: 3 - probed C4, C12, C9 (3 killed, 0 not)
**Proofs**: `proofs.md` at 4c187c6; re-run with `--mutations` at a196de4: 14 pass, 0 fail, 3 killed (proofs.md restored)
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| A finished turn still raises the Dock badge. The Goal says "Nenhuma notificação de fim de turno, por nenhum canal" and the Success Criteria say "Zero notificações de fim de turno". The `attention` spec counts the Dock as a channel. AC 1 lists only the Dock bounce, and Out of Scope keeps only the sidebar "Nova resposta" marker, not the Dock number | `badgeCount` (`src/shared/attention.ts:150`) returns `waiting + unread`, and `pendingOf` makes `unread` from a `Stop`. A throwaway test at a196de4 (`stateFor('Stop')` -> `pendingSummary` -> `badgeCount(..., true)`) returned `1`. `useAttention.ts:58` sends it to `app.setBadgeCount` (`src/main/index.ts:499`) | Ask the user. Either (a) have the Dock count only `waiting`: add a new QA-03 criterion and a check that asserts `badgeCount({ waiting: 0, unread: 2 }, true)` is `0` and `({ waiting: 1, unread: 2 }, true)` is `1`, or (b) add "Número no Dock conta respostas não vistas" to Out of Scope with `Confirmed: y` | 0630898 |

## Notes (not findings)

- Leftover code from the `stop` kind is unreachable now, and nothing announces or sounds a `Stop`. `toastMs(_kind)` always returns 10 s. `InboxItem` (`NotificationCenter.tsx:95`) and `Toasts.tsx:36` still have a `wait ? ... : MessageSquareText/text-run` branch that is always true. `'Stop'` in `src/` is only state (`stateFor` -> `idle`) and the `unread` marker.
- Own examples passed at a196de4: tool names that are close but not exact (`''`, `undefined`, `askuserquestion`, `mcp__x__AskUserQuestion`) stay not-a-question; `PreToolUse AskUserQuestion` with no previous state is `waiting`; the sequence question -> `idle_prompt` -> answer gives `waiting`/`AskUserQuestion`, then `running`/`null`; a stored profile carrying only `onStop` and `sounds.stop` loses both and keeps `attention: 'none'` and `volume: 5`; `notifications: null` falls back to the defaults.
- Spec behaviour, as AC 2 states: a `PreToolUse` from a background subagent during an open question turns the session back to `running`, and the amber state is lost while the question is still open.
