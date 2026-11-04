# attention proofs

**HEAD**: 75c918c
**Tree**: clean
**Result**: 51 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/attention.test.ts -t "waiting state is pending waiting"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/attention.test.ts -t "stop newer than seen is unread"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/attention.test.ts -t "seen after stop clears unread"` | 1 | 1 | pass |
| C46 | `npx vitest run tests/attention.test.ts -t "stop while viewing is not pending"` | 1 | 1 | pass |
| C4 | `npx vitest run tests/attention.test.ts -t "running exited and plain idle are not pending"` | 1 | 1 | pass |
| C5 | `npx vitest run tests/hook-bridge.test.ts -t "idle_prompt keeps the previous state"` | 2 | 2 | pass |
| C6 | `npx vitest run tests/attention.test.ts -t "summary counts waiting and unread"` | 1 | 1 | pass |
| C45 | `npx vitest run tests/attention.test.ts -t "idle reminder announces nothing"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/attention.test.ts -t "waiting badge"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/attention.test.ts -t "unread badge"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/attention.test.ts -t "sorts waiting unread pinned recent"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/attention.test.ts -t "pending chats stay visible"` | 1 | 1 | pass |
| C11 | `walk - chat A waiting while worktree B is open: A's worktree row has the amber tint` | - | - | pass (Walked) |
| C12 | `npx vitest run tests/attention.test.ts -t "summary filters by worktree paths"` | 1 | 1 | pass |
| C13 | `walk - worktree with two tabs, the inactive one finishes: its tab shows the solid run dot` | - | - | pass (Walked) |
| C14 | `npx vitest run tests/attention.test.ts -t "toast only when focused and not viewing"` | 1 | 1 | pass |
| C15 | `walk - toast from chat A, click "Abrir chat": chat A tab active, toast gone` | - | - | pass (Walked) |
| C16 | `npx vitest run tests/attention.test.ts -t "toast queue keeps the 3 newest"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/attention.test.ts -t "toast lasts 10s for attention and 6s for stop"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/attention.test.ts -t "inbox keeps the 50 newest"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/attention.test.ts -t "unread count"` | 1 | 1 | pass |
| C20 | `walk - open the bell, click chat A's item: chat A opens, the bell count drops by 1` | - | - | pass (Walked) |
| C21 | `npx vitest run tests/attention.test.ts -t "reading a session marks its items read"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/attention.test.ts -t "mark all read"` | 1 | 1 | pass |
| C49 | `walk - bell with items, click "Limpar": the popover shows "Nenhuma notificação" and the bell shows no count` | - | - | pass (Walked) |
| C23 | `npx vitest run tests/attention.test.ts -t "desktop follows enabled and focus"` | 1 | 1 | pass |
| C24 | `npx vitest run tests/notify-click.test.ts -t "click brings the window forward on the chat"` | 1 | 1 | pass |
| C25 | `npx vitest run tests/attention.test.ts -t "badge counts waiting plus unread"` | 1 | 1 | pass |
| C26 | `npx vitest run tests/attention.test.ts -t "badge is 0 when dockBadge is off"` | 1 | 1 | pass |
| C27 | `npx vitest run tests/attention.test.ts -t "bounce only for attention when unfocused"` | 1 | 1 | pass |
| C28 | `npx vitest run tests/sounds.test.ts -t "options list none presets and files"` | 1 | 1 | pass |
| C29 | `npx vitest run tests/attention.test.ts -t "app sound plays the chosen sound unless viewing"` | 1 | 1 | pass |
| C30 | `npx vitest run tests/attention.test.ts -t "no app sound for none or appSound off"` | 1 | 1 | pass |
| C31 | `npx vitest run tests/attention.test.ts -t "desktop is silent when the app sound plays"` | 1 | 1 | pass |
| C32 | `npx vitest run tests/sounds-service.test.ts -t "imports an allowed file"` | 1 | 1 | pass |
| C33 | `npx vitest run tests/sounds-service.test.ts -t "rejects other types and big files"` | 1 | 1 | pass |
| C34 | `walk - Preferências › Sons, pick ping for "aguardando" and press ▶: ping plays` | - | - | pass (Walked) |
| C35 | `npx vitest run tests/sounds.test.ts -t "unknown choice falls back to the default"` | 1 | 1 | pass |
| C36 | `npx vitest run tests/sounds-service.test.ts -t "remove deletes the file"` | 1 | 1 | pass |
| C37 | `npx vitest run tests/sounds.test.ts -t "notification defaults"` | 1 | 1 | pass |
| C38 | `npx vitest run tests/sounds.test.ts -t "old prefs get the new fields"` | 1 | 1 | pass |
| C39 | `npx vitest run tests/attention.test.ts -t "trigger off blocks every channel"` | 1 | 1 | pass |
| C40 | `npx vitest run tests/sounds.test.ts -t "volume clamps"` | 1 | 1 | pass |
| C41 | `walk - Preferências › No app › Testar: toast "IAide" shows and the waiting sound plays` | - | - | pass (Walked) |
| C42 | `npx vitest run tests/hook-bridge.test.ts -t "notification without type is waiting"` | 2 | 2 | pass |
| C43 | `walk - close chat A's tab after it finishes, click its center item: a new tab resumes chat A` | - | - | pass (Walked) |
| C47 | `npx vitest run tests/attention.test.ts -t "without a window the system sound plays"` | 1 | 1 | pass |
| C48 | `npx vitest run tests/notify-click.test.ts -t "click with the window closed opens a new one on the chat"` | 1 | 1 | pass |
| C44 | `npx vitest run tests/attention.test.ts -t "in-app channels ignore desktop settings"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C5 an idle_prompt reminder refreshes the time, so a Stop the user already saw turns unread again | `src/main/services/hookBridge.ts:114` | yes |
| C5/C45 the idle_prompt reminder fires every channel (rule moved from main/index.ts to attentionKind) | `src/shared/attention.ts:115` | yes |
| C3/C46 a Stop on the chat the user is looking at turns it unread (rule moved from useAttention.ts deps to seenOnLive) | `src/shared/attention.ts:109` | yes |
