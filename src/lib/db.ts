const KEY='eljohn-manuscript-v1'
export function loadState():any{ try{ const s=JSON.parse(localStorage.getItem(KEY)||'{"projects":[],"chapters":[],"versions":[]}'); return {projects:s.projects||[],chapters:s.chapters||[],versions:s.versions||[]} }catch{ return {projects:[],chapters:[],versions:[]} } }
export function saveState(s:any){ localStorage.setItem(KEY,JSON.stringify(s)) }
export function countWords(t:string){ return (t||'').trim() ? (t.trim().match(/\S+/g)||[]).length : 0 }
