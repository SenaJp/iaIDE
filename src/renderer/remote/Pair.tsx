import { type ReactNode, useEffect, useState } from 'react'
import { PAIR_EXPIRED } from '@shared/remote'

/** Opened from the QR "2. Parear": trades the one-time token in the URL fragment for the device cookie. */
export function Pair({ onPaired }: { onPaired: () => void }): ReactNode {
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('t')
    // The token is spent either way: keep it out of the history and of a reload.
    history.replaceState(null, '', '/')
    if (!token) return setError(PAIR_EXPIRED)
    fetch('/api/pair', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, touch: navigator.maxTouchPoints })
    })
      .then((res) => (res.ok ? onPaired() : setError(PAIR_EXPIRED)))
      .catch(() => setError(PAIR_EXPIRED))
  }, [])
  return (
    <div className="safe-x safe-top flex h-full flex-col items-center justify-center gap-3 text-center">
      <p className="text-[17px] font-semibold">IAide</p>
      <p className={error ? 'text-err' : 'text-ink-muted'}>{error ?? 'Pareando…'}</p>
    </div>
  )
}
