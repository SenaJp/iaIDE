# Background verification

**Verdict**: FAIL
**Mutations**: 3 - probed C19, C11, C2
**Proofs**: `proofs.md` at c07ed09
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| Choosing a preset or moving a slider can stop repainting the window and no test fails (BG-01 AC 2, BG-03 AC 1-3) | mutation `C2 choosing a preset saves but is not painted until restart` not killed: `PreferencesView.tsx` savePrefs `if (next.theme !== prev.theme \|\| next.background !== prev.background)` -> `if (next.theme !== prev.theme)`; the renderer wiring that calls `applyBackground` has no test | move the "background or theme changed -> applyTheme + applyBackground + setTerminalTheme" decision into a testable function (or test `savePrefs` with `applyBackground` mocked) and assert it fires when only `background` changes | 12e0a6a |
| A body that stalls after the headers arrive is not covered by C11; dropping its timeout mapping goes unnoticed | mutation `C11 body-read stall past 15 s no longer reports the timeout message` not killed (`if (timedOut) throw new Error(ERR.timeout)` -> `if (false)` in the body loop of `downloadImage`); `backgrounds-service.test.ts` "timeout" only hangs inside `fetchFn`. Behaviour at HEAD is correct (own example: stream enqueues 10 bytes then errors on abort -> "O download demorou mais de 15 s") | add a second case to the "timeout" test: headers + partial body, stream errors on `signal` abort, assert the timeout message at 15 s | 12e0a6a |
| https-only is checked on the typed link only; a redirect to `http://` (or any host) is downloaded and saved | own example: `fetchFn` returns a 200 `image/png` with `url: 'http://evil.example/a.png'`, `redirected: true` -> `downloadImage('https://x/a', ...)` resolves with the bytes instead of refusing; `src/main/index.ts` passes `net.fetch(u, init)` with the default `redirect: 'follow'` | pass `redirect: 'manual'` / check `res.url` starts with `https://` after the fetch and throw `ERR.https`; add a test with a redirected response | 12e0a6a |
| `iaide-bg://` serves names with no image extension (spec edge case: extension outside png/jpg/jpeg/webp/gif -> 404) | own example: `resolveBackgroundPath('iaide-bg://user/png', dirs)` returns `/u/png` instead of null; `isImageName` takes `name.split('.').pop()` as the extension, so a dotless name equal to `png`/`jpg`/... passes | require a dot and an image extension, e.g. `/^[a-z0-9][a-z0-9._-]*\.(png\|jpe?g\|webp\|gif)$/i`, and add `iaide-bg://user/png` to the C19 refusal list | 12e0a6a |

Probed without finding: traversal via `%2e%2e%2f`, `%2F`, `%5C`, unknown hosts (mutation killed), file:// scheme; download size bound by header and by streamed body (15 MB exact accepted, +1 refused); packaged preset path is covered by `asarUnpack: resources/**`.
