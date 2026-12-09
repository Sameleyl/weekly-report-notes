import { contextBridge, ipcRenderer } from 'electron'
import {
  APP_EVENTS,
  IPC_CHANNELS,
  type AppEvent,
  type DesktopApi,
  type Envelope,
  type IpcChannel,
  type IpcInput,
  type IpcOutput
} from '../shared/types'

const allowedChannels = new Set<string>(IPC_CHANNELS)
const allowedEvents = new Set<string>(APP_EVENTS)

const api: DesktopApi = {
  invoke<C extends IpcChannel>(channel: C, payload: IpcInput<C>): Promise<Envelope<IpcOutput<C>>> {
    if (!allowedChannels.has(channel)) {
      return Promise.resolve({
        ok: false,
        error: { code: 'ERR_INTERNAL_001', message: `非法通道：${channel}` }
      })
    }
    return ipcRenderer.invoke(channel, payload) as Promise<Envelope<IpcOutput<C>>>
  },
  on(event: AppEvent, listener: (payload: unknown) => void): () => void {
    if (!allowedEvents.has(event)) return () => undefined
    const wrapped = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload)
    ipcRenderer.on(event, wrapped)
    return () => {
      ipcRenderer.removeListener(event, wrapped)
    }
  },
  off(event: AppEvent): void {
    if (!allowedEvents.has(event)) return
    ipcRenderer.removeAllListeners(event)
  }
}

contextBridge.exposeInMainWorld('desktop', api)
