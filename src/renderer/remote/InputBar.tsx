import { type ReactNode, useRef, useState } from 'react'
import { QUICK_KEYS, promptCheck, waitStrip } from '@shared/remote'
import type { LiveStatus } from '@shared/types'
import { conn } from './conn'

/** Prompt box and the keys a phone keyboard lacks; both write to the chat's PTY on the Mac. */
export function InputBar({ ptyId, status }: { ptyId: string; status: LiveStatus | undefined }): ReactNode {
  const [text, setText] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const check = promptCheck(text)
  const strip = waitStrip(status)
  const grow = (): void => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`
  }
  const send = (): void => {
    if (!check.ok) return
    conn.send({ t: 'prompt', ptyId, text })
    setText('')
    requestAnimationFrame(grow)
  }
  return (
    <div className="safe-x safe-bottom shrink-0 border-t border-line bg-panel pt-2">
      {strip && <div className="mb-2 rounded-[8px] bg-wait/15 px-3 py-1.5 text-[13px] text-wait">{strip}</div>}
      <div className="mb-2 grid grid-cols-5 gap-1.5">
        {QUICK_KEYS.map((k) => (
          <button
            key={k.id}
            // Keeps the keyboard up: the textarea does not lose focus to a key tap.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => conn.send({ t: 'key', ptyId, key: k.id })}
            className="rounded-[8px] bg-raised py-2 text-[13px] text-ink active:bg-line"
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="flex items-end gap-2">
        <textarea
          ref={area}
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            grow()
          }}
          placeholder="Mensagem para o Claude"
          className="max-h-36 min-h-10 flex-1 resize-none rounded-[10px] border border-line bg-raised px-3 py-2 text-[16px] text-ink outline-none placeholder:text-ink-faint focus:border-focus"
        />
        <button
          onPointerDown={(e) => e.preventDefault()}
          disabled={!check.ok}
          onClick={send}
          className="h-10 shrink-0 rounded-[10px] bg-focus px-4 text-[15px] font-semibold text-ground disabled:opacity-40"
        >
          Enviar
        </button>
      </div>
      {check.message && <p className="mt-1 text-[12px] text-err">{check.message}</p>}
    </div>
  )
}
