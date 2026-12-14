
// Advanced Manuscript Studio v2.0 — Phase 0 + 1 + 2 + 3 + 4 + 5
// Electron main: local-only, no cloud, no external AI.
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
let mainWindow;
const DEFAULT_PROJECTS_DIR = path.join(app.getPath('documents'), 'ManuscriptStudio', 'Projects');
function ensureDir(p){ if(!fs.existsSync(p)) fs.mkdirSync(p, {recursive:true}); }
function createWindow(){
  mainWindow = new BrowserWindow({ width: 1400, height: 900, webPreferences: { preload: path.join(__dirname,'preload.js'), contextIsolation:true, nodeIntegration:false }, title: 'Advanced Manuscript Studio — Phase 5' });
  mainWindow.loadFile(path.join(__dirname,'renderer','index.html'));
  mainWindow.on('closed', ()=> mainWindow=null);
}
app.whenReady().then(()=>{ ensureDir(DEFAULT_PROJECTS_DIR); createWindow(); app.on('activate', ()=>{ if(BrowserWindow.getAllWindows().length===0) createWindow(); }); });
app.on('window-all-closed', ()=>{ if(process.platform!=='darwin') app.quit(); });
function slugify(s){ return s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80) || 'untitled'; }
ipcMain.handle('ms:get-projects-dir', async ()=> DEFAULT_PROJECTS_DIR);
ipcMain.handle('ms:list-projects', async ()=>{
  ensureDir(DEFAULT_PROJECTS_DIR);
  const dirs = fs.readdirSync(DEFAULT_PROJECTS_DIR, {withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name);
  return dirs.map(slug=>{ const p = path.join(DEFAULT_PROJECTS_DIR, slug, 'project.json'); try{ return JSON.parse(fs.readFileSync(p,'utf8')); }catch(e){ return {slug, title: slug}; } });
});
ipcMain.handle('ms:create-project', async (e, {title, author, type, template})=>{
  const slug = slugify(title); const base = path.join(DEFAULT_PROJECTS_DIR, slug); ensureDir(base);
  for(const sub of ['manuscript','research','references','media','exports','snapshots','backups']) ensureDir(path.join(base, sub));
  const project = { id: Date.now().toString(), slug, title, author, type, template, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), units:[], research:[], glossary:[], reviewers:[], snapshots:[], scrapyard:[], activity:[], publishing:{subtitle:'',contributors:'',language:'English',publisher:'',pubDate:'',isbn:'',copyright:'',description:'',keywords:'',bisac:'',coverNote:'',series:'',volume:'',trimSize:'6x9',marginTop:'0.75',marginBottom:'0.75',marginInside:'0.75',marginOutside:'0.75',gutter:'0.25',font:'Serif',fontSize:'11',lineSpacing:'1.4',header:'Book Title',footer:'Page Numbers',format:'Both'}, proofCorrections:[], proofRounds:[{id:'1',name:'Round 1'}], backups:[], extensions:[], governance:{aiEnabled:false, allowExternal:false, retention:'Keep All', externalCalls:0, audit:[]}, lastVerified:null, verification:null };
  fs.writeFileSync(path.join(base,'project.json'), JSON.stringify(project,null,2));
  fs.writeFileSync(path.join(base,'metadata.json'), JSON.stringify({title, author, type, template, version:1},null,2));
  return project;
});
ipcMain.handle('ms:export-archive', async (e, project)=>{
  const r = await dialog.showSaveDialog(mainWindow, { defaultPath: `${project.slug}-archive.json`, filters:[{name:'Manuscript Archive', extensions:['json']}]});
  if(r.canceled) return null; fs.writeFileSync(r.filePath, JSON.stringify(project,null,2)); return r.filePath;
});
ipcMain.handle('ms:pick-archive', async ()=>{
  const r = await dialog.showOpenDialog(mainWindow, { properties:['openFile'], filters:[{name:'Manuscript Archive', extensions:['json','md','txt','docx','doc']}]});
  if(r.canceled) return null; return { path: r.filePaths[0], content: fs.readFileSync(r.filePaths[0],'utf8') };
});
ipcMain.handle('ms:ai-status', async ()=> ({ mode:'local-only', enabled:false, externalCalls:0, policy:'No manuscript text is sent to external AI providers.' }));
