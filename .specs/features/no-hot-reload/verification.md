# No Hot Reload verification

**Verdict**: FAIL
**Mutations**: 3 - probed C1, C2/C5, C3
**Proofs**: `proofs.md` at 652c95f (the mutation rerun at a8e1581 had 7 pass, 0 fail, 3 killed)
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| AC 3 and the confirmed assumption ("⌘R does not pick up edits") fail for `src/renderer/index.html`. With `watch: null` Vite still reads `index.html` from disk on every request, so an edit to it (the CSP meta, the title, the entry script) reaches the window on the next reload. C3 is green because it checks the config value and not what a reload serves. | Vite 8.3.5 `node_modules/vite/dist/node/chunks/node.js:18305`: `indexHtmlMiddleware` calls `fsp.readFile(filePath)` on each request, and nothing caches it. Throwaway probe (Vite `createServer` with `server: { hmr: false, watch: null }` on a scratch root, files edited after the first request): `html NEW`, `main (loaded before edit) OLD`. | Freeze the HTML in a small renderer plugin, e.g. `{ name: 'freeze-index-html', transformIndexHtml: { order: 'pre', handler: (html) => (frozen ??= html) } }`. Then replace or extend C3 with a vitest that starts a Vite server from the renderer config, edits a module and `index.html` after the first request, and asserts both still come back with the old content. If the team accepts the exception instead, add an Assumptions row with `Confirmed: y`. | d345427 |

## Notes (not findings)

- **The core claim holds.** `server.watch: null` makes Vite use `createNoopWatcher` (`node.js:24821-24826`), so nothing calls `moduleGraph.onFileChange`. `doTransform`/`getCachedTransformResult` (`node.js:20061-20092`) then serves the cached `transformResult` of every module already loaded, and a reload gets old code. `hmr: false` only gates `handleHMRUpdate` (`node.js:25014`). It is not enough by itself: in the same probe with `watch: {}` and `hmr: false`, a reload served `main NEW`. Both settings are needed, and together they cover every module loaded at startup.
- **Latent gap.** A module requested for the first time after an edit is read from disk (probe: `lazy (first loaded after edit) NEW`). `src/renderer` has no `import()` or `React.lazy` today, so nothing reaches the window this way now. A future lazy route would reopen the gap, and the behavioural test proposed above would catch it.
- **electron-vite 6.0.0** passes the renderer config to Vite's `createServer` without overriding `server` (`node_modules/electron-vite/dist/chunks/lib-CLhLGLN3.js:57`). Its `-w`/`--watch` flag only sets `build.watch` for main and preload (`dist/cli.js:19`). The edge case holds: with `--watch` by hand, a preload rebuild sends `full-reload` (`lib-CLhLGLN3.js:44`). The window reloads, but renderer modules stay cached, so renderer edits still do not appear.
- **Assertion level.** C1 asserts the exact script string, so `-w`, `--watch` or any other suffix fails it. C2, C3 and C5 assert config values: they are tight for those values but are a level below the behaviour the criteria name. The finding above is the case where that difference matters.
