import type { IpcApi, IpcChannel, IpcEventName, IpcEvents } from '../shared/types'

declare global {
  interface Window {
    iaide: {
      invoke<C extends IpcChannel>(channel: C, ...args: Parameters<IpcApi[C]>): Promise<Awaited<ReturnType<IpcApi[C]>>>
      on<E extends IpcEventName>(event: E, cb: (payload: IpcEvents[E]) => void): () => void
      platform: string
    }
  }
}

export {}
