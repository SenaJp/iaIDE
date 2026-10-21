import { contextBridge, ipcRenderer } from 'electron'
import type { IpcApi, IpcChannel, IpcEventName, IpcEvents } from '@shared/types'

const api = {
  invoke<C extends IpcChannel>(channel: C, ...args: Parameters<IpcApi[C]>): Promise<Awaited<ReturnType<IpcApi[C]>>> {
    return ipcRenderer.invoke(channel, ...args)
  },
  on<E extends IpcEventName>(event: E, cb: (payload: IpcEvents[E]) => void): () => void {
    const listener = (_e: Electron.IpcRendererEvent, payload: IpcEvents[E]): void => cb(payload)
    ipcRenderer.on(event, listener)
    return () => ipcRenderer.removeListener(event, listener)
  },
  platform: process.platform
}

export type IaideApi = typeof api

contextBridge.exposeInMainWorld('iaide', api)
