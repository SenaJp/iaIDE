/**
 * Run `fn` immediately on the first call, then at most once per `ms`: calls made inside the
 * window collapse into one trailing run when it closes.
 */
export function leadingThrottle(fn: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  let dirty = false
  const open = (): void => {
    timer = setTimeout(() => {
      timer = null
      if (dirty) {
        dirty = false
        fn()
        open()
      }
    }, ms)
  }
  return () => {
    if (timer) {
      dirty = true
      return
    }
    fn()
    open()
  }
}
