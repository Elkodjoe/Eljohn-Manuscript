import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('eljohn', {
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  version: () => ipcRenderer.invoke('app:version'),
})
