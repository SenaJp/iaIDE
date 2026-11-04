# Music verification

**Verdict**: FAIL
**Mutations**: 3 - probed C3, C28, C6
**Proofs**: `proofs.md` at 88d51b1
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C3: "marcá-la como a atual" não é provado na view. `musicView` pode mostrar sempre a estação salva (`settings.stationId`) em vez da selecionada e nenhum teste falha; nenhum teste de view usa estação tocando ≠ estação salva | mutation `C3 view shows the saved station instead of the one selected` (`src/shared/music.ts:110`) não morta. Em HEAD funciona: exemplo próprio `settings box-lofi + playing soma-dronezone -> "Drone Zone"` passa | em `select plays the chosen station` (`tests/music.test.ts:101`), assert `musicView(on, <estado após select brown>)` com `name: 'Ruído marrom'` || 603be0a - C3 `select plays the chosen station` |
| C28: reescolher a estação enquanto ela ainda carrega pode reiniciar o stream (`stopAll` + novo `src`) e nenhum teste falha; o teste cobre só `playing` | mutation `C28 reselecting the station while it loads restarts it` (`src/shared/music.ts:78`, `live` -> `status === 'playing'`) não morta. Em HEAD funciona: exemplo próprio `loading brown + select brown -> loading brown` passa | em `selecting the playing station keeps playing` (`tests/music.test.ts:106`), adicionar o caso `at('loading')` -> igual || b48c8b7 - C28 `selecting the playing station keeps playing` (identity: `toBe`) |
| C6/C8: Pausar com o player parado pode virar "Pausado" e nenhum teste falha. O caminho é real: `MusicWidget.tsx:28` chama `pause()` ao montar com o player desligado; ao religar, o widget mostraria "Pausado" em vez de nome + categoria (AC 8) | mutation `C6/C8 pause while idle turns idle into Pausado` (`src/shared/music.ts:80`) não morta | em `pause shows paused` (`tests/music.test.ts:110`), assert `musicReducer(at('idle'), { type: 'pause' })` igual a `at('idle')` || 603be0a - C6 `pause shows paused` |
| C27 é mais frouxo que MUSIC-05 AC 2 ("o catálogo SHALL usar só URLs https"): filtra por `category !== 'noise'`, então uma estação de Ruído com URL `http://` passaria | `tests/music.test.ts:55` | filtrar por `s.url !== null` em vez da categoria || 603be0a - C27 `streams use https` |
| C11 / Goal "Ruído marrom funcionar sem internet": provado só por `url === null` no catálogo. O caminho que gera o som (`player.ts:79`, renderer = walk pela Matrix) não tem walk offline; C29 toca o ruído só com rede | Checks C11 (unit) e C29 (walk online); Success Criteria "Ruído marrom toca com o Wi-Fi desligado" sem prova | adicionar walk a C11: Wi-Fi desligado, escolher "Ruído marrom": "Tocando" e som contínuo || 603be0a - new check C30 (walk offline, already in `**Walked:**`: proxy to `127.0.0.1:9`, "Ruído marrom" "Tocando", AudioContext running) |

Exemplos próprios (descartados, não commitados): ruído marrom no tamanho real do buffer (48 kHz × 20 s, seed 42) e buffers de 1–3 amostras - faixa, pontas ≤ 0,001 e passo < 1/10 do branco passam; volume 0 e 1 exatos e `stationId: ''` -> `box-lofi` passam. `check_proofs.py` atualizou `proofs.md` (HEAD 88d51b1, seção `## Mutations`).
