import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('eljohn', {
  invoke: (channel: string, ...args: any[]) => ipcRenderer.invoke(channel, ...args),
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  version: () => ipcRenderer.invoke('app:version'),
})
