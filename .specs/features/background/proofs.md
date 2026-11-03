# background proofs

**HEAD**: 12e0a6a
**Tree**: clean
**Result**: 23 pass, 0 fail; mutations 3 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/backgrounds.test.ts -t "catalog has 8 presets"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/backgrounds.test.ts -t "preset url and merge"` | 2 | 2 | pass |
| C3 | `npx vitest run tests/backgrounds.test.ts -t "translucent tokens"` | 1 | 1 | pass |
| C4 | `walk - relaunch with a preset saved: first screenshot after load already shows the photo` | - | - | pass (Walked) |
| C5 | `npx vitest run tests/backgrounds-service.test.ts -t "imports a picked file"` | 1 | 1 | pass |
| C6 | `npx vitest run tests/backgrounds-service.test.ts -t "downloads an https image"` | 1 | 1 | pass |
| C7 | `npx vitest run tests/backgrounds-service.test.ts -t "rejects non-https"` | 2 | 2 | pass |
| C8 | `npx vitest run tests/backgrounds-service.test.ts -t "http error status"` | 1 | 1 | pass |
| C9 | `npx vitest run tests/backgrounds-service.test.ts -t "wrong content-type"` | 1 | 1 | pass |
| C10 | `npx vitest run tests/backgrounds-service.test.ts -t "over 15 MB"` | 1 | 1 | pass |
| C11 | `npx vitest run tests/backgrounds-service.test.ts -t "timeout"` | 2 | 2 | pass |
| C12 | `npx vitest run tests/backgrounds-service.test.ts -t "deletes previous user images"` | 1 | 1 | pass |
| C13 | `npx vitest run tests/backgrounds.test.ts -t "dim and blur"` | 1 | 1 | pass |
| C14 | `npx vitest run tests/backgrounds.test.ts -t "dim and blur"` | 1 | 1 | pass |
| C15 | `npx vitest run tests/backgrounds.test.ts -t "translucent tokens"` | 1 | 1 | pass |
| C16 | `npx vitest run tests/backgrounds.test.ts -t "clamps"` | 1 | 1 | pass |
| C17 | `npx vitest run tests/backgrounds.test.ts -t "no background keeps solid theme"` | 1 | 1 | pass |
| C18 | `npx vitest run tests/backgrounds.test.ts -t "sanitize"` | 1 | 1 | pass |
| C21 | `npx vitest run tests/backgrounds-service.test.ts -t "rejects non-https redirects"` | 1 | 1 | pass |
| C20 | `walk - worktree view › Abrir shell with a preset active: .xterm-viewport computes rgba(0, 0, 0, 0) and the pho` | - | - | pass (Walked) |
| C19 | `npx vitest run tests/backgrounds-service.test.ts -t "resolveBackgroundPath"` | 2 | 2 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |

## Mutations

| Mutation | Location | Killed |
| --- | --- | --- |
| C19 unknown iaide-bg host served from the user folder | `src/main/services/backgrounds.ts:27` | yes |
| C11 body-read stall past 15 s no longer reports the timeout message | `src/main/services/backgrounds.ts:80` | yes |
| C2 choosing a preset saves but is not painted until restart (rule moved from PreferencesView.savePrefs to prefsEffects) | `src/shared/preferences.ts:18` | yes |
