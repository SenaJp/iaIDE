# no-hot-reload proofs

**HEAD**: 652c95f
**Tree**: clean
**Result**: 7 pass, 0 fail; mutations 0 killed, 0 not

| Check | Proof | Ran | Passed | Result |
| --- | --- | --- | --- | --- |
| C1 | `npx vitest run tests/dev-config.test.ts -t "dev script does not watch main"` | 1 | 1 | pass |
| C2 | `npx vitest run tests/dev-config.test.ts -t "renderer has no hmr"` | 1 | 1 | pass |
| C3 | `npx vitest run tests/dev-config.test.ts -t "renderer does not watch files"` | 1 | 1 | pass |
| C4 | `walk - npm run dev running, edit a renderer string: window unchanged after reload; stop and rerun: new string ` | - | - | pass (Walked) |
| C5 | `npx vitest run tests/dev-config.test.ts -t "renderer has no hmr"` | 1 | 1 | pass |
| Build | `npm run typecheck` | - | - | pass |
| Build | `npm run build` | - | - | pass |
