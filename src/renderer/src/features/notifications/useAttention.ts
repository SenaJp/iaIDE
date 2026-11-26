import { useEffect, useState } from 'react'
import { type AttentionItem, badgeCount, pendingSummary, routeAttention, viewedSession } from '@shared/attention'
import { type CleanupResult, cleanupNotices, openTargetOf } from '@shared/cleanup'
import { api, call } from '../../lib/api'
import { playSound } from '../../lib/sound'
import { useStore } from '../../store'
import { openChat, worktreeOf } from '../sessions/sessionMenu'

/**
 * Go to the chat an attention item came from: its tab, or a resumed one when no tab is open. With no chat behind it
 * (a cleanup notice of a worktree without one) it opens the worktree at `cwd`; with neither, nothing.
 */
export function openAttentionChat(sessionId: string, cwd: string): void {
  const target = openTargetOf({ sessionId, cwd })
  if (!target) return
  if (target.kind === 'worktree') return useStore.getState().setView({ kind: 'worktree', path: worktreeOf(target.path) })
  const t = useStore.getState().terminals.find((x) => x.sessionId === sessionId)
  openChat({ sessionId, cwd: t?.cwd ?? cwd, ptyId: t?.ptyId ?? null, indexed: true, pinned: false })
}

/** After a cleanup: a center item and a toast per worktree kept with unsaved work. */
export function notifySkipped(result: CleanupResult): void {
  const s = useStore.getState()
  for (const item of cleanupNotices(result.skipped, Date.now())) s.pushAttention(item, { toast: true, center: true })
}

/** Route one attention event from main to the toast, the center and the app sound. */
export function receiveAttention(item: AttentionItem): void {
  const s = useStore.getState()
  const n = s.prefs.notifications
  const r = routeAttention(item.kind, n, { focused: document.hasFocus(), viewing: viewedSession(s.view, s.activePty, s.terminals, document.hasFocus()) === item.sessionId })
  s.pushAttention(item, r)
  if (r.appSound && item.kind === 'attention') playSound(n.sounds[item.kind], item.kind, n.sounds.volume, s.soundFiles)
}

export function refreshSoundFiles(): Promise<void> {
  return call('sounds:list').then((f) => useStore.getState().setSoundFiles(f))
}

/** The window's attention controller: routes main's events, tracks the chat on screen, keeps the Dock count. Mount once. */
export function useAttention(): void {
  const [focused, setFocused] = useState(() => document.hasFocus())
  const viewing = useStore((s) => viewedSession(s.view, s.activePty, s.terminals, focused))
  const live = useStore((s) => s.live)
  const seen = useStore((s) => s.seen)
  const dockBadge = useStore((s) => s.prefs.notifications.dockBadge)

  useEffect(() => {
    void refreshSoundFiles()
    const onFocus = (): void => setFocused(true)
    const onBlur = (): void => setFocused(false)
    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    const offEvent = api.on('attention:event', receiveAttention)
    const offOpen = api.on('attention:open', ({ sessionId, cwd }) => openAttentionChat(sessionId, cwd))
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
      offEvent()
      offOpen()
    }
  }, [])

  // Opening a chat sees it; its later live events are seen by the store as they land (`seenOnLive`).
  useEffect(() => {
    const s = useStore.getState()
    s.setViewing(viewing)
    void call('attention:viewing', viewing)
    if (!viewing) return
    s.markSeen(viewing)
    s.readInbox(viewing)
  }, [viewing])

  const count = badgeCount(pendingSummary(live, seen), dockBadge)
  useEffect(() => {
    void call('attention:badge', count)
  }, [count])
}
