# remote-access proofs

**HEAD**: bd5b875
**Tree**: clean
**Result**: 51 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/remote-access.test.ts -t "RA-01"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/remote-access.test.ts tests/remote-rules.test.ts -t "RA-02"` | 3 | 3 | pass |
| C3 | `npx vitest run tests/remote-access.test.ts tests/remote-server.test.ts -t "RA-03"` | 2 | 2 | pass |
| C4 | `npx vitest run tests/remote-access.test.ts tests/remote-server.test.ts -t "RA-04"` | 2 | 2 | pass |
| C5 | `npx vitest run tests/remote-certs.test.ts -t "RA-05"` | 2 | 2 | pass |
| C6 | `npx vitest run tests/remote-certs.test.ts tests/remote-server.test.ts tests/remote-access.test.ts -t "RA-06"` | 3 | 3 | pass |
| C7 | `npx vitest run tests/remote-certs.test.ts -t "RA-07"` | 1 | 1 | pass |
| C8 | `npx vitest run tests/remote-server.test.ts -t "RA-08"` | 1 | 1 | pass |
| C9 | `walk - click the Smartphone button in the sidebar shows the modal titled "Aparelhos"` | - | - | pass (Walked) |
| C10 | `npx vitest run tests/remote-rules.test.ts -t "RA-10"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/remote-rules.test.ts -t "RA-11"` | 1 | 1 | pass |
| C12 | `npx vitest run tests/remote-rules.test.ts tests/remote-certs.test.ts -t "RA-12"` | 2 | 2 | pass |
| C13 | `npx vitest run tests/remote-server.test.ts tests/remote-certs.test.ts -t "RA-13"` | 2 | 2 | pass |
| C14 | `npx vitest run tests/remote-pairing.test.ts -t "RA-14"` | 2 | 2 | pass |
| C15 | `npx vitest run tests/remote-server.test.ts tests/remote-rules.test.ts -t "RA-15"` | 2 | 2 | pass |
| C16 | `npx vitest run tests/remote-pairing.test.ts tests/remote-server.test.ts -t "RA-16"` | 2 | 2 | pass |
| C17 | `npx vitest run tests/remote-pairing.test.ts tests/remote-server.test.ts -t "RA-17"` | 3 | 3 | pass |
| C18 | `npx vitest run tests/remote-devices.test.ts -t "RA-18"` | 1 | 1 | pass |
| C19 | `npx vitest run tests/remote-server.test.ts tests/remote-devices.test.ts tests/remote-static.test.ts -t "RA-19"` | 5 | 5 | pass |
| C20 | `npx vitest run tests/remote-server.test.ts -t "RA-20"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/remote-rules.test.ts -t "RA-21"` | 1 | 1 | pass |
| C22 | `npx vitest run tests/remote-rules.test.ts -t "RA-22"` | 1 | 1 | pass |
| C23 | `npx vitest run tests/remote-devices.test.ts tests/remote-server.test.ts -t "RA-23"` | 2 | 2 | pass |
| C24 | `npx vitest run tests/remote-devices.test.ts tests/remote-server.test.ts -t "RA-24"` | 2 | 2 | pass |
| C25 | `npx vitest run tests/remote-rules.test.ts -t "RA-25"` | 2 | 2 | pass |
| C26 | `npx vitest run tests/remote-server.test.ts -t "RA-26"` | 1 | 1 | pass |
| C27 | `npx vitest run tests/remote-rules.test.ts -t "RA-27"` | 1 | 1 | pass |
| C28 | `walk - tap a chat on the phone list at 390x844 shows the Conversa tab selected and the Terminal tab next to it` | - | - | pass (Walked) |
| C29 | `npx vitest run tests/remote-rules.test.ts -t "RA-29"` | 1 | 1 | pass |
| C30 | `npx vitest run tests/remote-server.test.ts -t "RA-30"` | 1 | 1 | pass |
| C31 | `npx vitest run tests/remote-mirror.test.ts tests/remote-term.test.ts -t "RA-31"` | 7 | 7 | pass |
| C32 | `npx vitest run tests/remote-mirror.test.ts tests/remote-term.test.ts tests/remote-server.test.ts -t "RA-32"` | 6 | 6 | pass |
| C33 | `npx vitest run tests/remote-server.test.ts -t "RA-33"` | 1 | 1 | pass |
| C34 | `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-34"` | 2 | 2 | pass |
| C35 | `npx vitest run tests/remote-rules.test.ts -t "RA-35"` | 1 | 1 | pass |
| C36 | `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-36"` | 2 | 2 | pass |
| C37 | `npx vitest run tests/remote-rules.test.ts -t "RA-37"` | 1 | 1 | pass |
| C38 | `npx vitest run tests/remote-server.test.ts -t "RA-38"` | 1 | 1 | pass |
| C39 | `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-39"` | 2 | 2 | pass |
| C40 | `npx vitest run tests/remote-rules.test.ts -t "RA-40"` | 1 | 1 | pass |
| C41 | `npx vitest run tests/remote-rules.test.ts -t "RA-41"` | 1 | 1 | pass |
| C42 | `npx vitest run tests/remote-rules.test.ts -t "RA-42"` | 2 | 2 | pass |
| C43 | `walk - at 375, 390, 820 and 1366 px document.scrollingElement.scrollWidth equals clientWidth on list, Conversa` | - | - | pass (Walked) |
| C44 | `npx vitest run tests/remote-rules.test.ts tests/remote-server.test.ts -t "RA-44"` | 2 | 2 | pass |
| C45 | `npx vitest run tests/remote-server.test.ts -t "RA-45"` | 1 | 1 | pass |
| C46 | `npx vitest run tests/remote-rules.test.ts -t "RA-46"` | 1 | 1 | pass |
| C47 | `npx vitest run tests/remote-server.test.ts -t "RA-47"` | 3 | 3 | pass |
| C48 | `npx vitest run tests/remote-dev.test.ts -t "RA-48"` | 1 | 1 | pass |
| C49 | `npx vitest run tests/remote-certs.test.ts -t "RA-49"` | 2 | 2 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C2: preferences:set from a window's stale copy overwrites the remote access switch (rule moved from index.ts to prefsToStore) | `src/shared/preferences.ts:49` | yes |
| C42: phone treats the 4401 close (revoked/unpaired) as a plain drop and keeps reconnecting (rule moved from conn.ts to closeEvent) | `src/shared/remote.ts:89` | yes |
| C16: an expired pairing token is still accepted | `src/main/services/remote/tokens.ts:30` | yes |
