import { useCallback, useEffect, useRef, useState } from 'react'
import { leadingThrottle } from '@shared/throttle'
import type { IpcApi, IpcChannel, IpcEventName, IpcEvents } from '@shared/types'

export const api = window.iaide

export function call<C extends IpcChannel>(channel: C, ...args: Parameters<IpcApi[C]>): Promise<Awaited<ReturnType<IpcApi[C]>>> {
  return api.invoke(channel, ...args)
}

/** Copy to the system clipboard (through main, so it works without window focus). */
export function copyText(text: string): Promise<void> {
  return call('clipboard:write', text)
}

/** Subscribe to a main-process push event for the component lifetime. */
export function useEvent<E extends IpcEventName>(event: E, cb: (p: IpcEvents[E]) => void): void {
  const ref = useRef(cb)
  ref.current = cb
  useEffect(() => api.on(event, (p) => ref.current(p)), [event])
}

/**
 * Run an IPC query, re-running when deps change and (throttled) when the index reports changes.
 * `refreshOn` = 'index' re-fetches on every `index:changed` event.
 */
export function useQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[],
  opts: { refreshOn?: 'index'; enabled?: boolean } = {}
): { data: T | null; error: string | null; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const enabled = opts.enabled ?? true
  const seq = useRef(0)

  const reload = useCallback(() => {
    if (!enabled) return
    const n = ++seq.current
    setLoading(true)
    fetcher()
      .then((d) => {
        if (n === seq.current) {
          setData(d)
          setError(null)
        }
      })
      .catch((e: Error) => n === seq.current && setError(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')))
      .finally(() => n === seq.current && setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled])

  useEffect(() => {
    reload()
  }, [reload])

  // First change refreshes at once (a deleted chat disappears right away); bursts while indexing collapse to one run per 800 ms.
  const reloadRef = useRef(reload)
  reloadRef.current = reload
  const [throttled] = useState(() => leadingThrottle(() => reloadRef.current(), 800))
  useEvent('index:changed', () => {
    if (opts.refreshOn === 'index') throttled()
  })

  return { data, error, loading, reload }
}

export function errorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
