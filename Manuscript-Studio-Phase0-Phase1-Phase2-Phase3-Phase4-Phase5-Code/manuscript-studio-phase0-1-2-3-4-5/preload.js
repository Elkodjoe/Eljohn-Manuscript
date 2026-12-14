
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('manuscriptStudio', {
  getProjectsDir: ()=> ipcRenderer.invoke('ms:get-projects-dir'),
  listProjects: ()=> ipcRenderer.invoke('ms:list-projects'),
  createProject: (d)=> ipcRenderer.invoke('ms:create-project', d),
  exportArchive: (p)=> ipcRenderer.invoke('ms:export-archive', p),
  pickArchive: ()=> ipcRenderer.invoke('ms:pick-archive'),
  aiStatus: ()=> ipcRenderer.invoke('ms:ai-status'),
  lockedDecisions: { stack:'Electron', sync:'Local-only', ai:'Local-only', interchange:'DOCX' }
});
