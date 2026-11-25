# No Hot Reload Specification

**Approved**: 2026-11-25 - user: "Quero desabilitar o hot reload desse projeto. Só deve aplicar as alterações se eu parar o npm e rodar de novo."

## Problem Statement

`npm run dev` roda `electron-vite dev --watch` e o renderer usa o HMR do Vite. Toda edição no checkout principal reinicia o processo main ou recarrega a janela, e o usuário usa esse mesmo app enquanto outras sessões editam o código.

## Goals

- [ ] Uma edição no código só chega ao app em execução depois de parar e rodar `npm run dev` de novo.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Mudar o build de produção (`npm run build`, `dist`) | Não tem hot reload |
| Um script extra com hot reload ligado | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Recarregar a janela à mão (⌘R) | Também não pega edições: o servidor do Vite não observa arquivos | "Só deve aplicar as alterações se eu parar o npm e rodar de novo" | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Dev sem recarga automática ⭐ MVP

**User Story**: Como usuário que roda o IAide pelo `npm run dev`, quero que edições no código não reiniciem nem recarreguem o app, para não ser interrompido.

**Why P1**: É o pedido.

**Acceptance Criteria**:

1. The system SHALL rodar `npm run dev` sem `--watch`, de modo que edições em `src/main` e `src/preload` não reiniciem o processo main.
2. The system SHALL rodar o servidor do renderer com HMR desligado, de modo que edições em `src/renderer` não atualizem nem recarreguem a janela.
3. The system SHALL rodar o servidor do renderer sem observar arquivos e servir o `index.html` lido no primeiro carregamento, de modo que recarregar a janela não traga edições feitas depois do início, nem nos módulos nem no `index.html`.
4. WHEN o usuário para e roda `npm run dev` de novo THEN o app SHALL abrir com o código atual.

**Independent Test**: Com `npm run dev` rodando, editar um arquivo do renderer e um do main: o app não muda; parar e rodar de novo: a edição aparece.

---

## Edge Cases

- IF o usuário roda `electron-vite dev --watch` direto, fora do script THEN o main SHALL reiniciar nas edições, mas o renderer SHALL continuar sem HMR.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| NOHMR-01 | P1: Dev sem recarga automática | Execute | Verified |

**Coverage:** 1 total, 1 mapped to tasks, 0 unmapped

---

## Sources

- Conversa de 2026-11-25: o pedido acima.
- `package.json` (`"dev": "electron-vite dev --watch"`), `electron.vite.config.ts`.

---

## Success Criteria

- [ ] Editar código com o app rodando não muda nada até reiniciar o `npm run dev`.

---

## Checks

**Mutations**: 3
**Build**: `npm run typecheck`; `npm run build`

**C1** - `npm run dev` has no `--watch` (NOHMR-01, AC 1)
Proof: `npx vitest run tests/dev-config.test.ts -t "dev script does not watch main"`

**C2** - Renderer server runs with HMR off (NOHMR-01, AC 2)
Proof: `npx vitest run tests/dev-config.test.ts -t "renderer has no hmr"`

**C3** - A real Vite server with the renderer settings serves the first `index.html` and module after both are edited (NOHMR-01, AC 3)
Proof: `npx vitest run tests/dev-config.test.ts -t "renderer does not watch files"`

**C4** - A restart of `npm run dev` shows the current code (NOHMR-01, AC 4)
Proof: walk - `npm run dev` running, edit a renderer string: window unchanged after reload; stop and rerun: new string shows

**C5** - Running `electron-vite dev --watch` by hand keeps the renderer without HMR (edge cases)
Proof: `npx vitest run tests/dev-config.test.ts -t "renderer has no hmr"`

## Handoff

**Dispatched:** Verifier over `de1ea5f..HEAD` after `docs(no-hot-reload): record walk`
**Walked:** 2026-11-25, `npm run dev` from this worktree with `IAIDE_USER_DATA=<scratchpad>/hmr-walk/profile` and an `IAIDE_DRIVER` polling the page `h1` every 2 s. After 10 s, edited `Overview.tsx` title to "Visão geral EDITADO" and appended a line to `src/main/services/menu.ts`: `h1` stayed "Visão geral" for 24 s, including after `webContents.reload()`; main pid unchanged and the dev log shows no rebuild or HMR line. Stopped and reran `npm run dev`: `h1` = "Visão geral EDITADO". Edits reverted.
