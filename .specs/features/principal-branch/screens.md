# Principal Branch screens

**Verifier**: independent sub-agent (author != verifier)
**Round**: 1
**Pictures**: author's (no browser can drive this Electron app; the author's 1x picture was judged as given)

| Screen | Compared with | Verdict | Finding |
| --- | --- | --- | --- |
| `captures/sidebar-coinzz.running.png` | `captures/sidebar-coinzz.png` | matches | 0 rows differ. The capture is non-binding (spec `## Sources`): only the look of the "principal" badge is kept (PRB-10), and everything else was judged by the render rules. The picture shows the state after Walked step (9), with the root checked out on `master`, so the rows are `master · principal` and then `feat/a`. |

### `captures/sidebar-coinzz.running.png`

Branch names, the project name and counts are sample data. The capture shows the old rule (the badge on the root's branch). The picture shows the new rule (the badge on `master`, the effective principal). That difference is intended.

| Element | Result | Picture draws |
| --- | --- | --- |
| project header: chevron on the left, color swatch, project name, worktree count; "new worktree" branch icon and `+` on the right | same | Note: the scratch project has no color, so the swatch slot is empty and the name sits where it does in the capture. The header has a rounded, slightly raised background, which is the pointer's hover/focus state left over from the walk. It is not a different component. |
| first row, line 1: branch name, then the "principal" badge on the same line | same | `master` + badge (PRB-10/PRB-11: the badge sits on the effective principal, not on the root's old branch) |
| "principal" badge drawing: small rounded chip, filled a little lighter than the sidebar, lowercase muted text that is smaller than the branch name, with a short gap after the name | same | Same chip: chip fill measured at rgb(35,45,56) in both images. Text is rgb(84,97,112) in the picture vs rgb(93,107,122) in the capture (1x antialiasing vs 2x), contrast 2.2 vs 2.6. The chip is about 47x14 px at 1x vs about 51x14 in the capture. It is muted by design, as in the capture, and readable. |
| first row, line 2: branch in muted monospace under the name | same | `master` in muted monospace |
| first row: chat count `1` right-aligned | same | Note: there's no count because `master` has no chats in the scratch data (sample data) |
| left vertical bar on each row | same | Note: the capture's first bar is lighter (selected row). In the picture no row is selected, so both bars are dark. |
| open chat card "Nova conversa" / "Parado" / "nova" under the first row | same | Note: this is the user's chat data, not this feature (excluded by the caller). The scratch rows have no chats, so no card is drawn. |
| following rows: other worktrees, name + muted monospace line, no badge | same | `feat/a` / `feat/a`, no badge |
| arrangement: header on top, rows stacked below it and indented under the header | same | |
| vertical scrollbar at the right edge of the row list | same | Note: it shows in the capture because the list overflows. The picture's two rows fit, so no scrollbar is drawn. |
| render: nothing overlapping, cut off, unreadable, or foreign to the app | same | Nothing overlaps or is clipped. The badge and names are legible at 1x. The rows use the same row component as the capture. |
