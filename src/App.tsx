import { useEffect, useMemo, useState } from 'react'
import { loadState, saveState, countWords } from './lib/db'
import type { Project, Chapter } from './types'
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36)
export default function App(){
  const [state,setState]=useState<any>(()=>loadState())
  const [projectId,setProjectId]=useState<string|null>(null)
  const [chapterId,setChapterId]=useState<string|null>(null)
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('Saved')
  const [showVersions,setShowVersions]=useState(false)
  useEffect(()=>{saveState(state)},[state])
  const projects:Project[]=state.projects||[]
  const versions:any[] = state.versions||[]
  const chapters:Chapter[]=useMemo(()=> (state.chapters||[]).filter((c:Chapter)=>c.project_id===projectId).sort((a:Chapter,b:Chapter)=>a.order_index-b.order_index),[state,projectId])
  const currentProject=projects.find(p=>p.id===projectId)
  const currentChapter=chapters.find(c=>c.id===chapterId)
  const filtered = search ? chapters.filter(c=>(c.title+c.content_md).toLowerCase().includes(search.toLowerCase())) : chapters
  const totalWords = chapters.reduce((s,c)=>s+(c.word_count||0),0)
  function createProject(){
    const title=prompt('Project title?','TWO DIRECTIONS IN A PERSON')||'Untitled'
    const p:Project={id:uid(),title,author:'Emmanuel Kodjoe',subtitle:'',created_at:new Date().toISOString(),updated_at:new Date().toISOString(),current_stage:'drafting',word_goal:50000}
    setState((s:any)=>({...s,projects:[...(s.projects||[]),p]})); setProjectId(p.id)
  }
  function deleteProject(id:string){ if(!confirm('Delete this project and all its chapters?'))return; setState((s:any)=>({...s,projects:(s.projects||[]).filter((p:Project)=>p.id!==id),chapters:(s.chapters||[]).filter((c:Chapter)=>c.project_id!==id)})); if(projectId===id){setProjectId(null);setChapterId(null)} }
  function addChapter(){
    if(!projectId)return
    const c:Chapter={id:uid(),project_id:projectId,title:`Chapter ${chapters.length+1}`,order_index:chapters.length,content_md:'',word_count:0,status:'draft',created_at:new Date().toISOString(),updated_at:new Date().toISOString()}
    setState((s:any)=>({...s,chapters:[...(s.chapters||[]),c]})); setChapterId(c.id)
  }
  function deleteChapter(id:string){ if(!confirm('Delete this chapter? A version is kept.'))return; const ch=(state.chapters||[]).find((c:Chapter)=>c.id===id); if(ch) setState((s:any)=>({...s,versions:[...(s.versions||[]),{id:uid(),chapter_id:id,content_md:ch.content_md,created_at:new Date().toISOString(),label:'Before delete: '+ch.title}]})); setState((s:any)=>({...s,chapters:(s.chapters||[]).filter((c:Chapter)=>c.id!==id)})); if(chapterId===id)setChapterId(null) }
  function moveChapter(id:string,dir:number){
    const list=[...chapters]; const i=list.findIndex(c=>c.id===id); const j=i+dir; if(i<0||j<0||j>=list.length)return; [list[i],list[j]]=[list[j],list[i]];
    const order:Record<string,number>={}; list.forEach((c,idx)=>order[c.id]=idx)
    setState((s:any)=>({...s,chapters:(s.chapters||[]).map((c:Chapter)=> c.project_id===projectId?{...c,order_index:order[c.id]??c.order_index}:c)}))
  }
  function updateChapter(text:string){
    if(!chapterId)return; setStatus('Saving...')
    setState((s:any)=>({...s,chapters:(s.chapters||[]).map((c:Chapter)=>c.id===chapterId?{...c,content_md:text,word_count:countWords(text),updated_at:new Date().toISOString()}:c)}))
    setTimeout(()=>setStatus('Saved • '+new Date().toLocaleTimeString()),300)
  }
  function saveVersion(){
    if(!currentChapter)return; setState((s:any)=>({...s,versions:[...(s.versions||[]),{id:uid(),chapter_id:currentChapter.id,content_md:currentChapter.content_md,created_at:new Date().toISOString(),label:currentChapter.title+' — manual save'}]})); alert('Version saved.')
  }
  function restoreVersion(v:any){ if(!confirm('Restore this version? Current text will be kept as a version.'))return; if(currentChapter) setState((s:any)=>({...s,versions:[...(s.versions||[]),{id:uid(),chapter_id:currentChapter.id,content_md:currentChapter.content_md,created_at:new Date().toISOString(),label:'Before restore'}],chapters:(s.chapters||[]).map((c:Chapter)=>c.id===currentChapter.id?{...c,content_md:v.content_md,word_count:countWords(v.content_md)}:c)})) }
  function exportProject(){
    const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=(currentProject?.title||'eljohn-manuscript')+'.json'; a.click()
  }
  function exportMarkdown(){
    if(!currentProject)return; const md=`# ${currentProject.title}\n\n${chapters.map(c=>`## ${c.title}\n\n${c.content_md}`).join('\n\n')}`; const blob=new Blob([md],{type:'text/markdown'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=(currentProject.title||'book')+'.md'; a.click()
  }
  function importBackup(e:any){ const f=e.target.files?.[0]; if(!f)return; const r=new FileReader(); r.onload=()=>{ try{ const d=JSON.parse(String(r.result)); if(!d.projects) throw new Error('Not an Eljohn backup'); if(confirm('Replace current data with this backup?')){ setState(d); setProjectId(null); setChapterId(null)} }catch(err){ alert('Could not read backup: '+err) } }; r.readAsText(f) }
  return (<div className="layout"><aside className="sidebar"><h1>Eljohn<br/>Manuscript</h1><p className="tag">Local-only • Offline-first • Phase 0</p>
    <button onClick={createProject}>+ New Project</button>
    <input placeholder="Search chapters..." value={search} onChange={e=>setSearch(e.target.value)} />
    <h3>Projects</h3>{projects.map(p=><div key={p.id} className={p.id===projectId?'item active':'item'}><span onClick={()=>{setProjectId(p.id);setChapterId(null)}}>{p.title}</span><button className="mini" onClick={()=>deleteProject(p.id)}>✕</button></div>)}
    {currentProject && <><h3>Chapters — {totalWords.toLocaleString()} words</h3><button onClick={addChapter}>+ Add Chapter</button>
    {filtered.map(c=><div key={c.id} className={c.id===chapterId?'item active':'item'}><span onClick={()=>setChapterId(c.id)}>{c.title} <small>{c.word_count}w • {c.status}</small></span><span><button className="mini" onClick={()=>moveChapter(c.id,-1)}>↑</button><button className="mini" onClick={()=>moveChapter(c.id,1)}>↓</button><button className="mini" onClick={()=>deleteChapter(c.id)}>✕</button></span></div>)}
    <button onClick={exportProject}>Export Project JSON (Backup)</button><button onClick={exportMarkdown}>Export Book (.md)</button><label className="filebtn">Restore Backup (JSON)<input type="file" accept=".json" hidden onChange={importBackup}/></label></>}
  </aside><main className="main">
    {!currentProject && <div className="empty"><h2>Welcome to Eljohn Manuscript</h2><p>Create a project. Everything stays on this machine.</p><button onClick={createProject}>Create Your First Project</button></div>}
    {currentProject && !currentChapter && <div className="empty"><h2>{currentProject.title}</h2><p>{chapters.length} chapters • {totalWords.toLocaleString()} words • Goal {currentProject.word_goal.toLocaleString()}</p><button onClick={addChapter}>Add Chapter</button></div>}
    {currentChapter && <><div className="topbar"><input value={currentChapter.title} onChange={e=>setState((s:any)=>({...s,chapters:(s.chapters||[]).map((c:Chapter)=>c.id===chapterId?{...c,title:e.target.value}:c)}))} /><select value={currentChapter.status} onChange={e=>setState((s:any)=>({...s,chapters:(s.chapters||[]).map((c:Chapter)=>c.id===chapterId?{...c,status:e.target.value}:c)}))}><option value="draft">draft</option><option value="in-review">in-review</option><option value="revised">revised</option><option value="final">final</option></select><button onClick={saveVersion}>Save Version (Ctrl+S)</button><button onClick={()=>setShowVersions(!showVersions)}>Versions ({versions.filter((v:any)=>v.chapter_id===chapterId).length})</button><span>{status} • {currentChapter.word_count} words</span></div>
    {showVersions && <div className="versions">{versions.filter((v:any)=>v.chapter_id===chapterId).slice().reverse().map((v:any)=><div key={v.id}>{v.label} — {new Date(v.created_at).toLocaleString()} <button onClick={()=>restoreVersion(v)}>Restore</button></div>)}{versions.filter((v:any)=>v.chapter_id===chapterId).length===0 && <div>No versions yet.</div>}</div>}
    <textarea value={currentChapter.content_md} onChange={e=>updateChapter(e.target.value)} placeholder="Write here... Markdown supported. Autosaves as you type." /></>}
  </main></div>)
}
