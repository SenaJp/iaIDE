# Scheduled Tasks screens

**Verifier**: independent sub-agent (author != verifier)
**Round**: 1

| Screen | Compared with | Verdict | Finding |
| --- | --- | --- | --- |
| `captures/sidebar-current.running.png` | `captures/sidebar-current.png` | matches | 0 rows differ |

Picture taken by this sub-agent: `npm run build`, then `npx electron-vite dev --remoteDebuggingPort 9356` (`preview` refused the flag) with the walk's profile (`IAIDE_USER_DATA=.../scratchpad/iaide-data`, tasks "Catch-up walk" and "Teste walk"), window 1480x920 at DPR 1, view Visão geral, "Tarefas" expanded (`aria-expanded=true`), sidebar separator dragged from x=264 to x=408 (aside measured 408 px), renderer clip 0 0 408 154. A second picture in the capture's own state (a view that is not in the nav, so no nav item is active, and the eye toggle pressed) was taken for rows 5 and 8: `scratchpad/screens/alt-state.png` (408x420) and `alt-state-154.png`; the toggle and view were restored afterwards.

### `captures/sidebar-current.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| 1. window chrome: macOS traffic lights (red, yellow, green) at the top-left | same | Note: the lights are drawn by the OS, not the renderer, so a CDP clip cannot show them; the window is `titleBarStyle: 'hiddenInset'` with `trafficLightPosition {14,14}` and the picture keeps that top-left area empty. |
| 2. top bar, right side: bold "IAide", bell icon, sidebar-toggle icon, in that order | same | |
| 3. nav row 1: grid icon + "Visão geral" | same | Note: rows sit at y≈55/83 against y≈59/90 in the capture (tighter spacing). |
| 4. nav row 2: storefront icon + "Marketplace" | same | |
| 5. nav state: no item drawn as active, both labels the same tone | same | Note: in the walked state (view Visão geral) "Visão geral" has the active pill; in a view outside the nav (`alt-state.png`) neither item is highlighted and both draw as in the capture. The pill belongs to another state. |
| 6. section header row under the nav: small dim title on the left, icon buttons flush right, full sidebar width | same | The row at this spot is now "Tarefas" (chevron, small dim title, "+" on the right), the approved addition above "Projetos" with the approved chevron; same type, colour (rgb 93,107,123) and right-aligned icon as the "Projetos" header. Note: header at y≈126 against y≈135. |
| 7. "Projetos" title: small dim text on the left | same | Pushed below the 154 px clip by the Tarefas section (approved addition); in the 420 px picture it is at y≈335 with the approved chevron, same type and tone. |
| 8. "Projetos" buttons on the right: eye (pressed: teal on a tinted square), "+", folder-plus | same | In the 420 px picture all three are present in that order. The eye is grey (unpressed) in the walk's profile; pressed (`alt-state.png`) it draws teal on a tinted square as in the capture. |
| 9. arrangement: top bar, then the two nav rows, then the section header(s) stacked below, all in one left column | same | Note: the 154 px clip's bottom edge cuts the first task row ("Catch-up walk" / "Todo dia 18:00"), which is whole in the 420 px picture; the cut is the clip's height, not the app. |
| 10. sidebar background: dark panel | same | Note: shade only - the capture's background is a translucent, textured dark (something showing through); the picture is a flat rgb(26,34,43) panel. |
