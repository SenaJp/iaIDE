import { type RefObject, useLayoutEffect, useRef } from 'react'

/** Keeps a scroller pinned to its end while it already was at the end; reading older content stays put. */
export function useFollow(ref: RefObject<HTMLElement | null>, dep: unknown): void {
  const atEnd = useRef(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = (): void => {
      atEnd.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 48
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [ref])
  useLayoutEffect(() => {
    const el = ref.current
    if (el && atEnd.current) el.scrollTop = el.scrollHeight
  }, [dep])
}
