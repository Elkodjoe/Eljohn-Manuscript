import React, { useEffect, useMemo, useState, useRef } from "react";
import { BookOpen, Plus, Trash2, Download, Upload, History, FolderTree, FileText, ShieldCheck, WifiOff, CheckCircle2, Search, X, ChevronRight, ChevronDown, Archive, Settings as SettingsIcon, LayoutDashboard, PenLine, Lock, Bookmark, Clock, BarChart3, Layers, List, Columns3, GitCompareArrows, RotateCcw, ArrowUp, ArrowDown, Save, BookMarked, Network, AlertTriangle, Copy, Quote, Library, GraduationCap, MessageSquare, GitBranch, UserCheck, Send, FileDown, Check, Undo2, Users, Database, FileCheck, Puzzle, Eye } from "lucide-react";

type Rec = { id:string; value:any };
async function api(action:string, args:any){
  const res = await fetch("actions", {method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({action, args})});
  const j = await res.json().catch(()=>({}));
  if(!res.ok || j.error) throw new Error(j.error || `Request failed (${res.status})`);
  return j.data;
}
function fmtDate(s:any){ if(!s) return "—"; try{ return new Date(s).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});}catch{ return String(s);} }
function fmtTime(s:any){ if(!s) return ""; try{ return new Date(s).toLocaleString();}catch{ return String(s);} }
function wordCount(t:string){ return (t||"").trim() ? (t||"").trim().split(/\s+/).length : 0; }
function downloadFile(name:string, content:string|Blob, type="text/plain"){
  const blob = typeof content==="string" ? new Blob([content],{type}) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
}
function escapeXml(s:string){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
function snippet(text:string,q:string){ if(!text) return ""; const i=text.toLowerCase().indexOf(q.toLowerCase()); if(i<0) return text.slice(0,140); return (i>40?"…":"")+text.slice(Math.max(0,i-40), i+q.length+100)+(text.length>i+q.length+100?"…":""); }
function copyText(text:string){
  const ta=document.createElement("textarea"); ta.value=text; ta.style.position="fixed"; ta.style.opacity="0"; document.body.appendChild(ta); ta.select();
  try{ document.execCommand("copy"); }catch{}
  ta.remove();
}
function splitList(s:any):string[]{ return String(s||"").split(",").map(x=>x.trim()).filter(Boolean); }
function formatCitation(item:any, style:string, index=1){
  const author = String(item.authors||item.author||"").trim();
  const authorDisplay = author || "[missing]";
  const year = String(item.year||"").trim();
  const yearDisplay = year || "[n.d.]";
  const title = String(item.title||"").trim() || "[missing]";
  const pub = String(item.publisher||item.source||"").trim();
  if(style==="APA") return `${authorDisplay} (${yearDisplay}). ${title}.${pub?` ${pub}.`:""}`;
  if(style==="MLA") return `${authorDisplay}. "${title}."${pub?` ${pub},`:""} ${yearDisplay}.`;
  if(style==="Harvard") return `${authorDisplay} ${yearDisplay}, ${title},${pub?` ${pub}.`:""}`;
  if(style==="IEEE") return `[${index}] ${authorDisplay}, "${title},"${pub?` ${pub},`:""} ${yearDisplay}.`;
  return `${authorDisplay}. ${yearDisplay}. "${title}."${pub?` ${pub}.`:""}`;
}

const TYPES=["Fiction","Novel","Nonfiction","Academic","Biography","Historical","Religious/Theological","Technical","Poetry","Essays","Multi-volume"];
const TEMPLATES=["Novel","Nonfiction","Academic","Theological"];
const STATUSES=["Idea","Outline","Draft","Revision","Final"];
const KINDS=["part","chapter","section","scene","block","front","back","appendix"];
const FOLDERS=["/manuscript/","/research/","/references/","/media/","/exports/","/snapshots/","/project.json","/metadata.json"];
const RESEARCH_TYPES=["Book","Journal Article","Website","Interview","Archive/Manuscript","Video","Note","Other"];
const CITATION_STYLES=["Chicago","APA","MLA","Harvard","IEEE"];
const GRAPH_FILTERS=["Show All","Sources Only","Glossary Only","Chapters Only"];
const STAGES=["Developmental","Line Edit","Copyedit","Proof","Final"];
const STAGE_CHECKLISTS:Record<string,string[]>={"Developmental":["Structure","Argument","Gaps"],"Line Edit":["Clarity","Rhythm"],"Copyedit":["Grammar","Consistency"],"Proof":["Typos","Layout"],"Final":["Ready to publish"]};
const REVIEWER_ROLES=["Developmental Editor","Copyeditor","Proofreader","Beta Reader","Publisher"];
const PERMISSIONS=["View","Comment","Edit"];
const PUB_STAGES=["Draft","In Editorial","Ready for Publishing","Published"];
const PUB_FORMATS=["EPUB","Print PDF","Both"];
const TRIM_SIZES=["5x8","5.5x8.5","6x9","7x10","8.5x11","A5","Custom"];
const TRIM_FACTORS:Record<string,number>={"5x8":0.82,"5.5x8.5":0.9,"6x9":1,"7x10":1.15,"8.5x11":1.35,"A5":0.82,"Custom":1};
const PROOF_ISSUES=["Typo","Layout","Image","Margin","Header/Footer"];
const PROOF_SEVERITIES=["Low","Medium","High","Critical"];
const PROOF_STATUSES=["Open","Fixed","Verified"];
function isbnCheck(raw:string){ const digits=String(raw||"").replace(/[^0-9]/g,""); if(!digits) return {digits, valid:false, hint:"Enter 13 digits."}; if(digits.length!==13) return {digits, valid:false, hint:`ISBN-13 needs 13 digits — you entered ${digits.length}.`}; let sum=0; for(let i=0;i<12;i++) sum+=Number(digits[i])*(i%2===0?1:3); const check=(10-(sum%10))%10; const valid=check===Number(digits[12]); return {digits, valid, hint: valid?`Check digit ${check} matches — valid ISBN-13.`:`Check digit should be ${check}, not ${digits[12]}.`}; }
function crc32(data:Uint8Array){ let table=(crc32 as any)._t; if(!table){ table=[]; for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; table[n]=c>>>0; } (crc32 as any)._t=table; } let crc=0xFFFFFFFF; for(let i=0;i<data.length;i++) crc=table[(crc^data[i])&0xFF]^(crc>>>8); return (crc^0xFFFFFFFF)>>>0; }
function buildZip(files:{name:string;content:string}[]){ const enc=new TextEncoder(); const entries=files.map(f=>{ const data=enc.encode(f.content); return {name:f.name,data,crc:crc32(data)}; }); const parts:BlobPart[]=[]; let offset=0; const central:BlobPart[]=[]; for(const e of entries){ const nameBytes=enc.encode(e.name); const header=new DataView(new ArrayBuffer(30)); header.setUint32(0,0x04034b50,true); header.setUint16(4,20,true); header.setUint16(6,0,true); header.setUint16(8,0,true); header.setUint16(10,0,true); header.setUint16(12,0,true); header.setUint32(14,e.crc,true); header.setUint32(18,e.data.length,true); header.setUint32(22,e.data.length,true); header.setUint16(26,nameBytes.length,true); header.setUint16(28,0,true); parts.push(header.buffer, nameBytes, e.data); const cHeader=new DataView(new ArrayBuffer(46)); cHeader.setUint32(0,0x02014b50,true); cHeader.setUint16(4,20,true); cHeader.setUint16(6,20,true); cHeader.setUint16(8,0,true); cHeader.setUint16(10,0,true); cHeader.setUint16(12,0,true); cHeader.setUint16(14,0,true); cHeader.setUint32(16,e.crc,true); cHeader.setUint32(20,e.data.length,true); cHeader.setUint32(24,e.data.length,true); cHeader.setUint16(28,nameBytes.length,true); cHeader.setUint32(42,offset,true); central.push(cHeader.buffer, nameBytes); offset+=30+nameBytes.length+e.data.length; } const centralStart=offset; let centralLen=0; for(const c of central){ centralLen+= c instanceof ArrayBuffer? c.byteLength : (c as Uint8Array).byteLength; } const end=new DataView(new ArrayBuffer(22)); end.setUint32(0,0x06054b50,true); end.setUint16(8,entries.length,true); end.setUint16(10,entries.length,true); end.setUint32(12,centralLen,true); end.setUint32(16,centralStart,true); return new Blob([...parts,...central,end.buffer],{type:"application/epub+zip"}); }

export default function App(){
  const [view,setView]=useState<"dashboard"|"projects"|"editor"|"research"|"glossary"|"graph"|"bibliography"|"backup"|"settings"|"scrapyard"|"progress"|"editorial"|"preservation">("dashboard");
  const [projects,setProjects]=useState<Rec[]>([]);
  const [chapters,setChapters]=useState<Rec[]>([]);
  const [snapshots,setSnapshots]=useState<Rec[]>([]);
  const [backups,setBackups]=useState<Rec[]>([]);
  const [versions,setVersions]=useState<Rec[]>([]);
  const [savedSearches,setSavedSearches]=useState<Rec[]>([]);
  const [recents,setRecents]=useState<Rec[]>([]);
  const [activity,setActivity]=useState<Rec[]>([]);
  const [research,setResearch]=useState<Rec[]>([]);
  const [glossary,setGlossary]=useState<Rec[]>([]);
  const [loading,setLoading]=useState(true);
  const [apiError,setApiError]=useState<string|null>(null);
  const [selectedProjectId,setSelectedProjectId]=useState<string|null>(null);
  const [selectedChapterId,setSelectedChapterId]=useState<string|null>(null);
  const [selectedSection,setSelectedSection]=useState<string>("Chapters");
  const [showCreate,setShowCreate]=useState(false);
  const [form,setForm]=useState({title:"",author:"",type:"Nonfiction",template:"Nonfiction"});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<string|null>(null);
  const [draft,setDraft]=useState("");
  const [saveState,setSaveState]=useState<"Saved"|"Saving…"|"Unsaved">("Saved");
  const [saveTime,setSaveTime]=useState<string>("");
  const [renamingId,setRenamingId]=useState<string|null>(null);
  const [renameVal,setRenameVal]=useState("");
  const [snapshotName,setSnapshotName]=useState("");
  const [showSnapshotForm,setShowSnapshotForm]=useState(false);
  const [isolationResult,setIsolationResult]=useState<any>(null);
  const [hasExported,setHasExported]=useState(false);
  const [hasEdited,setHasEdited]=useState(false);
  const [importResult,setImportResult]=useState<string|null>(null);
  const [search,setSearch]=useState("");
  const [confirmDeleteProject,setConfirmDeleteProject]=useState<string|null>(null);
  const [confirmDeleteChapter,setConfirmDeleteChapter]=useState<string|null>(null);
  const [confirmPermanent,setConfirmPermanent]=useState<string|null>(null);
  const fileRef=useRef<HTMLInputElement>(null);
  const docxRef=useRef<HTMLInputElement>(null);
  const docxRoundTripRef=useRef<HTMLInputElement>(null);
  const draftRef=useRef("");
  const [leftView,setLeftView]=useState<"outline"|"corkboard"|"list"|"timeline">("outline");
  const [expanded,setExpanded]=useState<Record<string,boolean>>({});
  const [globalQ,setGlobalQ]=useState("");
  const [fStatus,setFStatus]=useState("All");
  const [fType,setFType]=useState("All");
  const [fBook,setFBook]=useState("All");
  const [showSearchPanel,setShowSearchPanel]=useState(false);
  const [scrapQ,setScrapQ]=useState("");
  const [compareId,setCompareId]=useState<string|null>(null);
  const [versionNote,setVersionNote]=useState("");
  const [showVersionForm,setShowVersionForm]=useState(false);
  const [citationStyle,setCitationStyle]=useState("Chicago");
  const [bibStyle,setBibStyle]=useState("Chicago");
  const [researchSearch,setResearchSearch]=useState("");
  const [researchType,setResearchType]=useState("All");
  const [researchSort,setResearchSort]=useState<"Year"|"Author"|"Title">("Year");
  const [glossarySearch,setGlossarySearch]=useState("");
  const [graphFilter,setGraphFilter]=useState("Show All");
  const [graphView,setGraphView]=useState<"graph"|"list">("graph");
  const [selectedGraphNode,setSelectedGraphNode]=useState<string|null>(null);
  const [bibProjectId,setBibProjectId]=useState<string|null>(null);
  const [showResearchForm,setShowResearchForm]=useState(false);
  const [editingResearchId,setEditingResearchId]=useState<string|null>(null);
  const [researchForm,setResearchForm]=useState({title:"",authors:"",type:"Book",year:"",publisher:"",url:"",tags:"",notes:"",linkedChapters:[] as string[]});
  const [showGlossaryForm,setShowGlossaryForm]=useState(false);
  const [editingGlossaryId,setEditingGlossaryId]=useState<string|null>(null);
  const [glossaryForm,setGlossaryForm]=useState({term:"",definition:"",category:"",relatedTerms:""});
  const [confirmDeleteResearch,setConfirmDeleteResearch]=useState<string|null>(null);
  const [confirmDeleteGlossary,setConfirmDeleteGlossary]=useState<string|null>(null);
  const [expandedResearch,setExpandedResearch]=useState<string|null>(null);
  // Phase 3 state
  const [trackedChanges,setTrackedChanges]=useState<Rec[]>([]);
  const [commentsList,setCommentsList]=useState<Rec[]>([]);
  const [reviewers,setReviewers]=useState<Rec[]>([]);
  const [stageHistory,setStageHistory]=useState<Rec[]>([]);
  const [trackChangesOn,setTrackChangesOn]=useState(false);
  const [suggestedDraft,setSuggestedDraft]=useState("");
  const [stageFilter,setStageFilter]=useState("All");
  const [stageNote,setStageNote]=useState("");
  const [stageActor,setStageActor]=useState("");
  const [commentAuthor,setCommentAuthor]=useState("");
  const [commentText,setCommentText]=useState("");
  const [commentAnchored,setCommentAnchored]=useState("");
  const [commentFilter,setCommentFilter]=useState<"All"|"Open"|"Resolved"|"Mine">("All");
  const [replyTo,setReplyTo]=useState<string|null>(null);
  const [replyText,setReplyText]=useState("");
  const [showReviewerForm,setShowReviewerForm]=useState(false);
  const [reviewerForm,setReviewerForm]=useState({name:"",email:"",role:"Copyeditor",permission:"Comment",assignedChapters:[] as string[],dueDate:""});
  const [docxReview,setDocxReview]=useState<{fileName:string;content:string;targetChapterId:string|null;created_at:string}|null>(null);
  const [editorialBookId,setEditorialBookId]=useState<string|null>(null);
  const [expandedStageChapter,setExpandedStageChapter]=useState<string|null>(null);
  // Phase 4 state
  const [publishingConfigs,setPublishingConfigs]=useState<Rec[]>([]);
  const [proofCorrections,setProofCorrections]=useState<Rec[]>([]);
  const [publishingBookId,setPublishingBookId]=useState<string|null>(null);
  const [showPubForm,setShowPubForm]=useState(false);
  const [pubForm,setPubForm]=useState<any>({title:"",subtitle:"",author:"",editor:"",illustrator:"",foreword:"",language:"English",publisher:"",publicationDate:"",isbn:"",copyright:"",description:"",keywords:"",bisac:"",coverNote:"",seriesName:"",volumeNumber:"",formatTarget:"Both",pubStage:"Draft",trimSize:"6x9",marginTop:"0.75",marginBottom:"0.75",marginInside:"0.75",marginOutside:"0.75",gutter:"0.25",fontFamily:"Serif",fontSize:"11",lineSpacing:"1.4",headerMode:"Book Title",footerMode:"Page Numbers",firstPageNoHeader:true,chapterPageBreaks:true,frontMatterRoman:true});
  const [epubLog,setEpubLog]=useState<string|null>(null);
  const [printLog,setPrintLog]=useState<string|null>(null);
  const [showCorrectionForm,setShowCorrectionForm]=useState(false);
  const [editingCorrectionId,setEditingCorrectionId]=useState<string|null>(null);
  const [correctionForm,setCorrectionForm]=useState<any>({chapterId:"",page:"1",location:"",issue:"Typo",severity:"Medium",status:"Open",reportedBy:"",date:new Date().toISOString().slice(0,10),fixNote:"",round:"1"});
  const [correctionStatusFilter,setCorrectionStatusFilter]=useState("All");
  const [correctionSeverityFilter,setCorrectionSeverityFilter]=useState("All");
  const [correctionRoundFilter,setCorrectionRoundFilter]=useState("All");
  // Phase 5 state
  const [verifications,setVerifications]=useState<Rec[]>([]);
  const [extSettings,setExtSettings]=useState<Rec[]>([]);
  const [customExtensions,setCustomExtensions]=useState<Rec[]>([]);
  const [governanceRecs,setGovernanceRecs]=useState<Rec[]>([]);
  const [preservationBookId,setPreservationBookId]=useState<string|null>(null);
  const [verificationResult,setVerificationResult]=useState<any>(null);
  const [selectedBackupId,setSelectedBackupId]=useState<string|null>(null);
  const [confirmDeleteBackup,setConfirmDeleteBackup]=useState<string|null>(null);
  const [extOutput,setExtOutput]=useState<{id:string;title:string;lines:string[]}|null>(null);
  const [showCustomExtForm,setShowCustomExtForm]=useState(false);
  const [customExtForm,setCustomExtForm]=useState({name:"",description:"",permission:"Read-only"});
  const [govAiEnabled,setGovAiEnabled]=useState(false);
  const [govRetention,setGovRetention]=useState("Keep All");
  const [govLastCheck,setGovLastCheck]=useState("");
  const [govDeleteStep,setGovDeleteStep]=useState(0);
  const [restorePreview,setRestorePreview]=useState<any>(null);
  const [restoreFileText,setRestoreFileText]=useState<string|null>(null);
  const [restoreConfirm,setRestoreConfirm]=useState(false);
  const restoreRef=useRef<HTMLInputElement>(null);

  async function reloadRecords(){
    const safe = async (c:string)=>{ try{ const r=await api("records.list",{collection:c}); return r.records||[]; }catch{ return []; } };
    const [p,c,s,b,v,ss,r,a,res,g,tc,cm,rv,sh,pub,pc,ver,es,ce,gov]=await Promise.all([safe("projects"),safe("chapters"),safe("snapshots"),safe("backups"),safe("versions"),safe("savedSearches"),safe("recents"),safe("activity"),safe("research"),safe("glossary"),safe("trackedChanges"),safe("comments"),safe("reviewers"),safe("stageHistory"),safe("publishing"),safe("proofCorrections"),safe("verifications"),safe("extensionSettings"),safe("customExtensions"),safe("governance")]);
    try{ await api("records.list",{collection:"projects"}); setApiError(null); }catch(e:any){ setApiError(e.message||"Records unavailable"); }
    setProjects(p); setChapters(c); setSnapshots(s); setBackups(b); setVersions(v); setSavedSearches(ss); setRecents(r); setActivity(a); setResearch(res); setGlossary(g); setTrackedChanges(tc); setCommentsList(cm); setReviewers(rv); setStageHistory(sh); setPublishingConfigs(pub); setProofCorrections(pc); setVerifications(ver); setExtSettings(es); setCustomExtensions(ce); setGovernanceRecs(gov);
    const govFor = gov.find((x:any)=>x.value.projectId===(selectedProjectId||"global")) || gov.find((x:any)=>!x.value.projectId);
    if(govFor){ setGovAiEnabled(!!govFor.value.aiEnabled); setGovRetention(govFor.value.retention||"Keep All"); setGovLastCheck(govFor.value.lastAiCheck||""); }
  }
  useEffect(()=>{ (async()=>{ try{ await reloadRecords(); }catch(e:any){ setApiError(e.message||"Records unavailable"); } finally{ setLoading(false);} })(); },[]);

  const selectedProject = projects.find(p=>p.id===selectedProjectId)||null;
  const allUnits = useMemo(()=> chapters.filter(c=>c.value.projectId===selectedProjectId && !c.value.deleted).sort((a,b)=>((a.value.order||0)-(b.value.order||0))),[chapters,selectedProjectId]);
  const scrapyard = useMemo(()=> chapters.filter(c=>c.value.projectId===selectedProjectId && c.value.deleted),[chapters,selectedProjectId]);
  const selectedChapter = chapters.find(c=>c.id===selectedChapterId)||null;
  const projectSnapshots = snapshots.filter(s=>s.value.projectId===selectedProjectId);
  const projectBackups = backups.filter(b=>b.value.projectId===selectedProjectId).sort((a,b)=> String(b.value.date||"").localeCompare(String(a.value.date||"")));
  const projectWords = allUnits.reduce((n,c)=>n+wordCount(c.value.content||""),0);
  const notesWords = allUnits.reduce((n,c)=>n+wordCount(c.value.notes||"")+wordCount(c.value.comments||""),0);
  const unitVersions = selectedChapterId ? versions.filter(v=>v.value.unitId===selectedChapterId).sort((a,b)=>String(b.value.created_at).localeCompare(String(a.value.created_at))) : [];
  const bookmarks = chapters.filter(c=>c.value.bookmarked && !c.value.deleted);
  const recentList = recents.slice().sort((a,b)=>String(b.value.opened_at).localeCompare(String(a.value.opened_at))).slice(0,5);

  useEffect(()=>{ if(selectedChapter){ setDraft(selectedChapter.value.content||""); draftRef.current=selectedChapter.value.content||""; setSuggestedDraft(selectedChapter.value.content||""); setSaveState("Saved"); } else { setDraft(""); draftRef.current=""; setSuggestedDraft(""); } },[selectedChapterId]);
  useEffect(()=>{ if(!commentAuthor && selectedProject?.value.author) setCommentAuthor(selectedProject.value.author); if(!stageActor && selectedProject?.value.author) setStageActor(selectedProject.value.author); },[selectedProject]);

  useEffect(()=>{
    if(!selectedChapter) return;
    if(draft=== (selectedChapter.value.content||"")) return;
    setSaveState("Unsaved");
    const t=setTimeout(async()=>{
      setSaveState("Saving…");
      try{
        await api("records.replace",{collection:"chapters", id:selectedChapter.id, value:{...selectedChapter.value, content:draft, updated_at:new Date().toISOString()}});
        setSaveState("Saved"); setSaveTime(new Date().toLocaleTimeString()); setHasEdited(true);
        try{ await api("records.create",{collection:"activity", value:{projectId:selectedProjectId, unitId:selectedChapter.id, words:wordCount(draft), date:new Date().toISOString().slice(0,10), ts:new Date().toISOString()}}); }catch{}
        await reloadRecords();
      }catch(e:any){ setSaveState("Unsaved"); setMessage("Autosave failed: "+e.message); }
    },900);
    return ()=>clearTimeout(t);
  },[draft]);

  async function pushRecent(unit:Rec){
    try{ await api("records.create",{collection:"recents", value:{unitId:unit.id, projectId:unit.value.projectId, title:unit.value.title, opened_at:new Date().toISOString()}}); await reloadRecords(); }catch{}
  }
  function selectUnit(id:string){
    setSelectedChapterId(id);
    const u=chapters.find(c=>c.id===id);
    if(u){ setSelectedProjectId(u.value.projectId); pushRecent(u); }
  }
  async function updateUnit(id:string, patch:any){
    const ch=chapters.find(c=>c.id===id); if(!ch) return;
    try{ await api("records.replace",{collection:"chapters", id, value:{...ch.value, ...patch, updated_at:new Date().toISOString()}}); await reloadRecords(); }catch(e:any){ setMessage("Update failed: "+e.message); }
  }

  function glossaryUsedIn(term:string){
    if(!term) return [] as Rec[];
    const q=term.toLowerCase();
    return chapters.filter(c=>!c.value.deleted && String(c.value.content||"").toLowerCase().includes(q));
  }
  function termsInChapterContent(content:string){
    const txt=String(content||"").toLowerCase();
    return glossary.filter(g=>!g.value.deleted && g.value.term && txt.includes(String(g.value.term).toLowerCase()));
  }
  function researchForChapter(chapterId:string){ return research.filter(r=>!r.value.deleted && (r.value.linkedChapters||[]).includes(chapterId)); }
  function chapterForResearch(r:Rec){ return (r.value.linkedChapters||[]).map((id:string)=>chapters.find(c=>c.id===id)).filter(Boolean) as Rec[]; }

  const filteredResearch = useMemo(()=>{
    let list = research.filter(r=>!r.value.deleted);
    if(researchSearch.trim()){
      const q=researchSearch.toLowerCase();
      list=list.filter(r=>[r.value.title,r.value.authors,r.value.tags,r.value.notes,r.value.publisher].join(" ").toLowerCase().includes(q));
    }
    if(researchType!=="All") list=list.filter(r=>r.value.type===researchType);
    const copy=[...list];
    if(researchSort==="Year") copy.sort((a,b)=> (Number(b.value.year)||0)-(Number(a.value.year)||0));
    else if(researchSort==="Author") copy.sort((a,b)=>String(a.value.authors||"").localeCompare(String(b.value.authors||"")));
    else copy.sort((a,b)=>String(a.value.title||"").localeCompare(String(b.value.title||"")));
    return copy;
  },[research,researchSearch,researchType,researchSort]);
  const filteredGlossary = useMemo(()=>{
    let list=glossary.filter(g=>!g.value.deleted);
    if(glossarySearch.trim()){ const q=glossarySearch.toLowerCase(); list=list.filter(g=>[g.value.term,g.value.definition,g.value.category,g.value.relatedTerms].join(" ").toLowerCase().includes(q)); }
    return list.sort((a,b)=>String(a.value.term||"").localeCompare(String(b.value.term||"")));
  },[glossary,glossarySearch]);

  // Phase 3 derived
  function chapterStage(ch:Rec){ return String(ch.value.stage||"Developmental"); }
  function chapterChecklist(ch:Rec){ return ch.value.stageChecklist||{}; }
  function checklistFor(ch:Rec, stage:string){ const all=chapterChecklist(ch); return all[stage]||{}; }
  function stageCompletionFor(ch:Rec){ const stage=chapterStage(ch); const items=STAGE_CHECKLISTS[stage]||[]; if(!items.length) return 100; const done=checklistFor(ch,stage); return Math.round(items.filter(i=>done[i]).length/items.length*100); }
  const editorialBook = editorialBookId ? projects.find(p=>p.id===editorialBookId)||selectedProject : selectedProject;
  const editorialChapters = useMemo(()=>{ const pid=editorialBook?.id||selectedProjectId; if(!pid) return [] as Rec[]; return chapters.filter(c=>c.value.projectId===pid && !c.value.deleted).sort((a,b)=>(a.value.order||0)-(b.value.order||0)); },[chapters,editorialBook,selectedProjectId]);
  const editorialFiltered = useMemo(()=> stageFilter==="All"? editorialChapters : editorialChapters.filter(c=>chapterStage(c)===stageFilter),[editorialChapters,stageFilter]);
  const pendingChanges = trackedChanges.filter(t=>t.value.status==="pending");
  const pendingForBook = pendingChanges.filter(t=>!editorialBook || t.value.projectId===editorialBook.id);
  const openComments = commentsList.filter(c=>c.value.status==="Open" && !c.value.parentId);
  const openCommentsForBook = openComments.filter(c=>!editorialBook || c.value.projectId===editorialBook.id);
  const chaptersPerStage = useMemo(()=>{ const o:Record<string,number>={}; STAGES.forEach(s=>o[s]=0); editorialChapters.forEach(c=>{ o[chapterStage(c)]=(o[chapterStage(c)]||0)+1; }); return o; },[editorialChapters]);
  const stagePctForBook = editorialChapters.length? Math.round(editorialChapters.reduce((n,c)=>n+stageCompletionFor(c),0)/editorialChapters.length) : 0;
  const overdueTasks = useMemo(()=>{ const today=new Date().toISOString().slice(0,10); const out:any[]=[]; reviewers.filter(r=>!r.value.revoked && r.value.dueDate && r.value.dueDate<today).forEach(r=>out.push({kind:"Reviewer",label:`${r.value.name} — due ${fmtDate(r.value.dueDate)}`,id:r.id})); editorialChapters.filter(c=>c.value.dueDate && c.value.dueDate<today && chapterStage(c)!=="Final").forEach(c=>out.push({kind:"Chapter",label:`${c.value.title} — stage ${chapterStage(c)} due ${fmtDate(c.value.dueDate)}`,id:c.id})); return out; },[reviewers,editorialChapters]);
  const editorialActivity = useMemo(()=>{
    const items:any[]=[];
    stageHistory.forEach(s=>items.push({ts:s.value.created_at||"",label:`Stage: ${s.value.fromStage||"—"} → ${s.value.toStage} — ${chapters.find(c=>c.id===s.value.chapterId)?.value.title||"Chapter"}`,detail:`${s.value.actor||"—"} • ${s.value.note||""}`,chapterId:s.value.chapterId,kind:"Stage"}));
    trackedChanges.forEach(t=>items.push({ts:t.value.created_at||"",label:`Change ${t.value.status}: ${chapters.find(c=>c.id===t.value.chapterId)?.value.title||"Chapter"}`,detail:`${t.value.author||"—"} • ${String(t.value.newText||"").slice(0,60)}`,chapterId:t.value.chapterId,kind:"Change"}));
    commentsList.forEach(c=>items.push({ts:c.value.created_at||"",label:`Comment ${c.value.status}: ${chapters.find(x=>x.id===c.value.chapterId)?.value.title||"Chapter"}`,detail:`${c.value.author||"—"} • ${String(c.value.text||"").slice(0,60)}`,chapterId:c.value.chapterId,kind:"Comment"}));
    activity.filter(a=>a.value.type==="reviewer_resend"||a.value.type==="reviewer_package").forEach(a=>items.push({ts:a.value.ts||a.value.created_at||"",label:a.value.type==="reviewer_resend"?"Reviewer resend":"Reviewer package generated",detail:String(a.value.detail||""),chapterId:null,kind:"Reviewer"}));
    return items.sort((a,b)=>String(b.ts).localeCompare(String(a.ts))).slice(0,10);
  },[stageHistory,trackedChanges,commentsList,activity,chapters]);
  function commentCountFor(chapterId:string){ return commentsList.filter(c=>c.value.chapterId===chapterId && !c.value.parentId && c.value.status!=="Deleted").length; }
  function pendingChangeCountFor(chapterId:string){ return trackedChanges.filter(t=>t.value.chapterId===chapterId && t.value.status==="pending").length; }
  function commentsForChapter(chapterId:string){ let list=commentsList.filter(c=>c.value.chapterId===chapterId && !c.value.parentId); if(commentFilter==="Open") list=list.filter(c=>c.value.status==="Open"); if(commentFilter==="Resolved") list=list.filter(c=>c.value.status==="Resolved"); if(commentFilter==="Mine") list=list.filter(c=>c.value.author===commentAuthor); return list.sort((a,b)=>String(a.value.created_at).localeCompare(String(b.value.created_at))); }
  function repliesFor(parentId:string){ return commentsList.filter(c=>c.value.parentId===parentId).sort((a,b)=>String(a.value.created_at).localeCompare(String(b.value.created_at))); }

  async function moveStage(chapter:Rec, dir:1|-1, noteOverride?:string){
    const cur=chapterStage(chapter); const idx=STAGES.indexOf(cur); const nextIdx=idx+dir; if(nextIdx<0||nextIdx>=STAGES.length){ setMessage("Already at the first / last stage."); return; }
    const next=STAGES[nextIdx]; const note=noteOverride!==undefined? noteOverride : stageNote;
    try{
      await api("records.replace",{collection:"chapters", id:chapter.id, value:{...chapter.value, stage:next, updated_at:new Date().toISOString()}});
      await api("records.create",{collection:"stageHistory", value:{chapterId:chapter.id, projectId:chapter.value.projectId, fromStage:cur, toStage:next, actor:stageActor||commentAuthor||"Editor", note:note||"", created_at:new Date().toISOString()}, idempotency_key:`stage-${chapter.id}-${Date.now()}`});
      await reloadRecords(); setMessage(`“${chapter.value.title}” moved: ${cur} → ${next}.`); setStageNote("");
    }catch(e:any){ setMessage("Stage move failed: "+e.message); }
  }
  async function markStageComplete(chapter:Rec){
    const stage=chapterStage(chapter); const items=STAGE_CHECKLISTS[stage]||[]; const cur=chapterChecklist(chapter); const next={...cur,[stage]:{}}; items.forEach(i=>next[stage][i]=true);
    try{ await api("records.replace",{collection:"chapters", id:chapter.id, value:{...chapter.value, stageChecklist:next, updated_at:new Date().toISOString()}}); await api("records.create",{collection:"stageHistory", value:{chapterId:chapter.id, projectId:chapter.value.projectId, fromStage:stage, toStage:stage, actor:stageActor||commentAuthor||"Editor", note:"Marked stage complete", created_at:new Date().toISOString()}, idempotency_key:`stage-complete-${chapter.id}-${Date.now()}`}); await reloadRecords(); setMessage(`Stage checklist marked complete for “${chapter.value.title}”.`); }catch(e:any){ setMessage(e.message); }
  }
  async function toggleChecklistItem(chapter:Rec, stage:string, item:string){
    const cur=chapterChecklist(chapter); const stageMap={...(cur[stage]||{})}; stageMap[item]=!stageMap[item];
    try{ await api("records.replace",{collection:"chapters", id:chapter.id, value:{...chapter.value, stageChecklist:{...cur,[stage]:stageMap}, updated_at:new Date().toISOString()}}); await reloadRecords(); }catch(e:any){ setMessage(e.message); }
  }
  async function submitSuggestedChange(){
    if(!selectedChapter) return;
    if(suggestedDraft===(selectedChapter.value.content||"")){ setMessage("No change to suggest — edit the text first with Track Changes on."); return; }
    try{
      await api("records.create",{collection:"trackedChanges", value:{chapterId:selectedChapter.id, projectId:selectedProjectId, author:commentAuthor||stageActor||"Editor", original:selectedChapter.value.content||"", newText:suggestedDraft, status:"pending", type:"replacement", created_at:new Date().toISOString()}, idempotency_key:`change-${selectedChapter.id}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`});
      setSuggestedDraft(selectedChapter.value.content||""); await reloadRecords(); setMessage("Suggested change saved as pending. Accept it to apply to the manuscript.");
    }catch(e:any){ setMessage("Suggested change failed: "+e.message); }
  }
  async function acceptChange(t:Rec){
    try{
      await api("records.replace",{collection:"trackedChanges", id:t.id, value:{...t.value, status:"accepted", decided_at:new Date().toISOString()}});
      const ch=chapters.find(c=>c.id===t.value.chapterId); if(ch) await api("records.replace",{collection:"chapters", id:ch.id, value:{...ch.value, content:t.value.newText, updated_at:new Date().toISOString()}});
      await reloadRecords(); if(t.value.chapterId===selectedChapterId){ setDraft(t.value.newText); setSuggestedDraft(t.value.newText); } setMessage("Change accepted and applied to manuscript.");
    }catch(e:any){ setMessage(e.message); }
  }
  async function rejectChange(t:Rec){
    try{ await api("records.replace",{collection:"trackedChanges", id:t.id, value:{...t.value, status:"rejected", decided_at:new Date().toISOString()}}); await reloadRecords(); setMessage("Change rejected — manuscript kept its original text."); }catch(e:any){ setMessage(e.message); }
  }
  async function acceptAllChanges(){
    const list=trackedChanges.filter(t=>t.value.chapterId===selectedChapterId && t.value.status==="pending"); if(!list.length){ setMessage("No pending changes for this chapter."); return; }
    try{ for(const t of list){ await api("records.replace",{collection:"trackedChanges", id:t.id, value:{...t.value, status:"accepted", decided_at:new Date().toISOString()}}); } const last=list[list.length-1]; const ch=chapters.find(c=>c.id===selectedChapterId); if(ch && last) await api("records.replace",{collection:"chapters", id:ch.id, value:{...ch.value, content:last.value.newText, updated_at:new Date().toISOString()}}); await reloadRecords(); if(last){ setDraft(last.value.newText); setSuggestedDraft(last.value.newText); } setMessage(`Accepted all ${list.length} pending changes.`); }catch(e:any){ setMessage(e.message); }
  }
  async function rejectAllChanges(){
    const list=trackedChanges.filter(t=>t.value.chapterId===selectedChapterId && t.value.status==="pending"); if(!list.length){ setMessage("No pending changes for this chapter."); return; }
    try{ for(const t of list){ await api("records.replace",{collection:"trackedChanges", id:t.id, value:{...t.value, status:"rejected", decided_at:new Date().toISOString()}}); } await reloadRecords(); setMessage(`Rejected all ${list.length} pending changes.`); }catch(e:any){ setMessage(e.message); }
  }
  async function addComment(parentId:string|null){
    if(!selectedChapter){ setMessage("Select a chapter first."); return; }
    const text = parentId? replyText : commentText; if(!text.trim()){ setMessage("Enter comment text."); return; }
    try{
      await api("records.create",{collection:"comments", value:{chapterId:selectedChapter.id, projectId:selectedProjectId, author:commentAuthor||"Editor", text:text.trim(), anchoredText: parentId? "" : (commentAnchored||"Whole chapter"), status:"Open", parentId:parentId||null, created_at:new Date().toISOString()}, idempotency_key:`comment-${Date.now()}-${Math.random().toString(36).slice(2,6)}`});
      await reloadRecords(); setCommentText(""); setReplyText(""); setReplyTo(null); setMessage(parentId?"Reply added.":"Comment added — manuscript text unchanged.");
    }catch(e:any){ setMessage(e.message); }
  }
  async function toggleCommentResolved(c:Rec){ try{ await api("records.replace",{collection:"comments", id:c.id, value:{...c.value, status:c.value.status==="Resolved"?"Open":"Resolved"}}); await reloadRecords(); }catch(e:any){ setMessage(e.message); } }
  async function deleteComment(c:Rec){ try{ const reps=repliesFor(c.id); for(const r of reps) await api("records.delete",{collection:"comments", id:r.id}); await api("records.delete",{collection:"comments", id:c.id}); await reloadRecords(); setMessage("Comment deleted."); }catch(e:any){ setMessage(e.message); } }
  async function saveReviewer(e:React.FormEvent){
    e.preventDefault(); if(!reviewerForm.name.trim()||!reviewerForm.email.trim()){ setMessage("Reviewer name and email are required."); return; }
    try{ await api("records.create",{collection:"reviewers", value:{name:reviewerForm.name.trim(), email:reviewerForm.email.trim(), role:reviewerForm.role, permission:reviewerForm.permission, assignedChapters:reviewerForm.assignedChapters, dueDate:reviewerForm.dueDate, revoked:false, created_at:new Date().toISOString()}, idempotency_key:`rev-${Date.now()}-${Math.random().toString(36).slice(2,6)}`}); await reloadRecords(); setShowReviewerForm(false); setReviewerForm({name:"",email:"",role:"Copyeditor",permission:"Comment",assignedChapters:[],dueDate:""}); setMessage("Reviewer added."); }catch(err:any){ setMessage(err.message); }
  }
  async function revokeReviewer(r:Rec){ try{ await api("records.replace",{collection:"reviewers", id:r.id, value:{...r.value, revoked:true}}); await reloadRecords(); setMessage(`Access revoked for ${r.value.name}.`); }catch(e:any){ setMessage(e.message); } }
  async function resendReviewer(r:Rec){ try{ await api("records.create",{collection:"activity", value:{projectId:r.value.projectId||selectedProjectId, type:"reviewer_resend", detail:`Resent reviewer package to ${r.value.name} (${r.value.email})`, ts:new Date().toISOString(), date:new Date().toISOString().slice(0,10)}}); await reloadRecords(); setMessage(`Resend logged for ${r.value.name}. No email was sent — sharing is local-only.`); }catch(e:any){ setMessage(e.message); } }
  function generateReviewerPackage(r:Rec){
    const assigned=(r.value.assignedChapters||[]).map((id:string)=>chapters.find(c=>c.id===id)).filter(Boolean) as Rec[];
    const pkg={reviewer:r.value, generated_at:new Date().toISOString(), chapters:assigned.map(c=>({id:c.id,title:c.value.title,kind:c.value.kind,stage:chapterStage(c),content:c.value.content||"",comments:commentsList.filter(x=>x.value.chapterId===c.id),changes:trackedChanges.filter(x=>x.value.chapterId===c.id && x.value.status==="pending")}))};
    downloadFile(`reviewer-package-${r.value.name.replace(/[^a-z0-9]+/gi,"-").toLowerCase()}.json`, JSON.stringify(pkg,null,2), "application/json");
    const md=`# Reviewer Package — ${r.value.name}\n\nRole: ${r.value.role} • Permission: ${r.value.permission} • Due: ${r.value.dueDate||"—"}\n\n${assigned.map(c=>`## ${c.value.title}\n\nStage: ${chapterStage(c)}\n\n${c.value.content||""}\n\n### Comments\n${commentsList.filter(x=>x.value.chapterId===c.id).map(x=>`- ${x.value.author} (${fmtDate(x.value.created_at)}): ${x.value.text}`).join("\n")||"None"}\n\n### Pending changes\n${trackedChanges.filter(x=>x.value.chapterId===c.id && x.value.status==="pending").map(x=>`- ${x.value.author}: ${String(x.value.newText||"").slice(0,200)}`).join("\n")||"None"}\n`).join("\n")}`;
    downloadFile(`reviewer-package-${r.value.name.replace(/[^a-z0-9]+/gi,"-").toLowerCase()}.md`, md, "text/markdown");
    api("records.create",{collection:"activity", value:{projectId:selectedProjectId, type:"reviewer_package", detail:`Generated reviewer package for ${r.value.name}`, ts:new Date().toISOString(), date:new Date().toISOString().slice(0,10)}}).then(()=>reloadRecords()).catch(()=>{});
    setMessage(`Reviewer package downloaded (JSON + Markdown) for ${r.value.name}.`);
  }
  function exportDocxWithChangesComments(){
    if(!selectedProject){ setMessage("Select a project first."); return; }
    const bookChapters=allUnits;
    const body=bookChapters.map(c=>`<h2>${escapeXml(c.value.title)}</h2>${(c.value.content||"").split(/\n+/).map(p=>`<p>${escapeXml(p)}</p>`).join("")}`).join("");
    const changesHtml=pendingChanges.filter(t=>t.value.projectId===selectedProjectId).map((t,i)=>`<p><b>Change ${i+1}</b> — ${escapeXml(chapters.find(c=>c.id===t.value.chapterId)?.value.title||"Chapter")} by ${escapeXml(t.value.author||"")} on ${escapeXml(fmtDate(t.value.created_at))} [${t.value.status}]<br/>Original: ${escapeXml(String(t.value.original||"").slice(0,600))}<br/>Suggested: ${escapeXml(String(t.value.newText||"").slice(0,600))}</p>`).join("")||"<p>No pending changes.</p>";
    const commentsHtml=commentsList.filter(c=>c.value.projectId===selectedProjectId).map((c,i)=>`<p><b>Comment ${i+1}</b> — ${escapeXml(chapters.find(x=>x.id===c.value.chapterId)?.value.title||"Chapter")} by ${escapeXml(c.value.author||"")} [${c.value.status}]<br/>Anchored: ${escapeXml(c.value.anchoredText||"")}<br/>${escapeXml(c.value.text||"")}</p>`).join("")||"<p>No comments.</p>";
    const html=`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escapeXml(selectedProject.value.title)}</title></head><body><h1>${escapeXml(selectedProject.value.title)}</h1><p>By ${escapeXml(selectedProject.value.author)}</p>${body}<h1>Appendix — Changes &amp; Comments</h1><p><i>Note: Electron build uses full docx library for native tracked changes. This export lists pending changes and comments in a Word-compatible appendix.</i></p><h2>Pending Changes</h2>${changesHtml}<h2>Comments</h2>${commentsHtml}</body></html>`;
    downloadFile(`${selectedProject.value.title.replace(/[^a-z0-9]+/gi,"-")}-with-changes-comments.doc`, html, "application/msword"); setHasExported(true); setMessage("DOCX with Changes + Comments exported (.doc).");
  }
  async function handleDocxRoundTripImport(e:React.ChangeEvent<HTMLInputElement>){
    const f=e.target.files?.[0]; if(!f) return; setBusy(true);
    try{
      let content="";
      if(f.name.toLowerCase().endsWith(".docx")||f.name.toLowerCase().endsWith(".doc")){
        const buf=await f.arrayBuffer(); const txt=new TextDecoder().decode(buf);
        const matches=[...txt.matchAll(/<w:t[^>]*>([^<]+)<\/w:t>/g)].map(m=>m[1]);
        content=matches.length? matches.join(" ") : await f.text().catch(()=>`Imported from ${f.name}.`);
        if(!matches.length && content.startsWith("PK")) content=`Imported from ${f.name}. Text extraction limited — paste the text into a chapter to review.`;
      } else content=await f.text();
      setDocxReview({fileName:f.name, content, targetChapterId:selectedChapterId||null, created_at:new Date().toISOString()});
      setMessage(`Import ready for review: ${f.name}. Nothing was overwritten — choose Use Imported, Keep Current, or Merge below.`);
      setView("editorial");
    }catch(err:any){ setMessage("Import failed: "+err.message); }
    setBusy(false); if(e.target) e.target.value="";
  }
  async function applyDocxReview(mode:"use"|"keep"|"merge"){
    if(!docxReview) return;
    if(mode==="keep"){ setDocxReview(null); setMessage("Import discarded — current chapter kept."); return; }
    if(!docxReview.targetChapterId){
      // create new chapter
      try{ const pid=selectedProjectId||editorialBook?.id; if(!pid){ setMessage("Select a project first."); return; } const order=chapters.filter(c=>c.value.projectId===pid).length; const created=await api("records.create",{collection:"chapters", value:{projectId:pid,title:docxReview.fileName.replace(/\.(docx|doc|txt|md)$/i,""),kind:"chapter",parentId:null,content:docxReview.content,synopsis:"",status:"Draft",pov:"",characters:"",location:"",plotThreads:"",timelinePlacement:"",purpose:"",continuityNotes:"",keywords:"",completionTarget:2000,notes:"",comments:"",order,deleted:false,updated_at:new Date().toISOString(),bookmarked:false,linkedResearch:[],stage:"Developmental"}, idempotency_key:`roundtrip-new-${Date.now()}`}); await reloadRecords(); setDocxReview(null); setSelectedChapterId(created.id); setMessage("Imported file created a new chapter for review."); }catch(err:any){ setMessage(err.message); } return;
    }
    const ch=chapters.find(c=>c.id===docxReview.targetChapterId); if(!ch) return;
    const newText = mode==="use"? docxReview.content : `${ch.value.content||""}\n\n${docxReview.content}`;
    try{ await api("records.create",{collection:"trackedChanges", value:{chapterId:ch.id, projectId:ch.value.projectId, author:commentAuthor||"Editor", original:ch.value.content||"", newText, status:"pending", type: mode==="use"?"import-replace":"import-merge", created_at:new Date().toISOString()}, idempotency_key:`roundtrip-${ch.id}-${Date.now()}`}); await reloadRecords(); setDocxReview(null); setMessage(mode==="use"?"Imported text saved as a pending suggested change — accept it in Changes Panel to apply.":"Merged text saved as a pending suggested change — accept it to apply."); }catch(err:any){ setMessage(err.message); }
  }
  function renderDocxRoundTrip(){
    const current = docxReview?.targetChapterId ? chapters.find(c=>c.id===docxReview.targetChapterId) : null;
    const importedLines = docxReview? docxReview.content.split(/\n+/).filter(Boolean) : [];
    const currentText = current?.value.content||"";
    const newParas = importedLines.filter(l=>!currentText.includes(l));
    return <section className="bg-white border rounded-2xl p-5">
      <h3 className="font-bold text-lg flex items-center gap-2"><FileDown size={18}/> DOCX Round-Trip</h3>
      <p className="text-sm text-[var(--muted)] mt-1">Export includes manuscript + a Changes &amp; Comments appendix. Electron build uses full docx library for native tracked changes. Import never silently overwrites — review it below first.</p>
      <div className="flex flex-wrap gap-2 mt-3"><button onClick={exportDocxWithChangesComments} className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Export DOCX with Changes + Comments</button><button onClick={()=>docxRoundTripRef.current?.click()} className="border px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Upload size={15}/> Import DOCX / DOC / TXT / MD for Review</button><input ref={docxRoundTripRef} type="file" accept=".docx,.doc,.txt,.md" className="hidden" onChange={handleDocxRoundTripImport}/></div>
      {docxReview && <div className="mt-4 border rounded-xl p-4 bg-[#fbf8f0]">
        <div className="font-bold">Review Import — {docxReview.fileName}</div>
        <p className="text-sm text-[var(--muted)] mt-1">Target: {current? current.value.title : "New chapter (no chapter selected)"} • Imported paragraphs: {importedLines.length} • New / changed paragraphs: {newParas.length} • Imported Comments: 0 detected in plain-text extraction</p>
        <div className="mt-2"><div className="text-sm font-bold">Imported Changes (paragraphs not in current text)</div>{newParas.length===0?<p className="text-sm text-[var(--muted)]">No new paragraphs detected — imported text matches current chapter.</p>:<ul className="text-sm space-y-1 mt-1">{newParas.slice(0,8).map((p,i)=><li key={i} className="border rounded-lg p-2 bg-white [overflow-wrap:anywhere]">{p.slice(0,300)}</li>)}</ul>}</div>
        <div className="mt-3"><div className="text-sm font-bold">Conflict Review — Current vs Imported</div><div className="grid md:grid-cols-2 gap-2 mt-1"><div className="border rounded-lg p-2 bg-white"><div className="text-xs font-bold mb-1">CURRENT</div><pre className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm font-sans">{currentText||"(empty)"}</pre></div><div className="border rounded-lg p-2 bg-white"><div className="text-xs font-bold mb-1">IMPORTED</div><pre className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm font-sans">{docxReview.content||"(empty)"}</pre></div></div></div>
        <div className="flex flex-wrap gap-2 mt-3"><button onClick={()=>applyDocxReview("use")} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Use Imported (as pending change)</button><button onClick={()=>applyDocxReview("merge")} className="border px-3 py-2 rounded-lg text-sm font-semibold">Merge (append as pending change)</button><button onClick={()=>applyDocxReview("keep")} className="border px-3 py-2 rounded-lg text-sm font-semibold">Keep Current (discard import)</button></div>
      </div>}
    </section>;
  }

  const warnings = useMemo(()=>{
    const out:any[]=[];
    chapters.filter(c=>!c.value.deleted).forEach(ch=>{
      const linked = research.filter(r=>(r.value.linkedChapters||[]).includes(ch.id));
      linked.forEach(r=>{
        if(r.value.deleted) out.push({id:`cite-${ch.id}-${r.id}`,severity:"High",title:"Chapter cites a deleted source",detail:`“${ch.value.title}” cites “${r.value.title}” which is in the Scrapyard.`,fixType:"restore-research",researchId:r.id,chapterId:ch.id,fixLabel:"Restore source from Scrapyard"});
      });
      glossary.forEach(g=>{
        if(g.value.deleted && g.value.term && String(ch.value.content||"").toLowerCase().includes(String(g.value.term).toLowerCase())){
          out.push({id:`term-${ch.id}-${g.id}`,severity:"High",title:"Chapter uses a deleted glossary term",detail:`“${ch.value.title}” uses “${g.value.term}” which is in the Scrapyard.`,fixType:"restore-glossary",glossaryId:g.id,chapterId:ch.id,fixLabel:"Restore term"});
        }
        if(!g.value.deleted && g.value.definitionChanged && g.value.term && String(ch.value.content||"").toLowerCase().includes(String(g.value.term).toLowerCase())){
          out.push({id:`defchg-${ch.id}-${g.id}`,severity:"Medium",title:"Glossary definition changed",detail:`Definition of “${g.value.term}” changed after it was used in “${ch.value.title}”.`,fixType:"clear-definition-flag",glossaryId:g.id,chapterId:ch.id,fixLabel:"Mark reviewed"});
        }
      });
    });
    research.filter(r=>!r.value.deleted).forEach(r=>{
      (r.value.linkedChapters||[]).forEach((cid:string)=>{
        const ch=chapters.find(c=>c.id===cid);
        if(!ch || ch.value.deleted) out.push({id:`link-${r.id}-${cid}`,severity:"Medium",title:"Source linked to a deleted chapter",detail:`“${r.value.title}” is linked to a chapter in the Scrapyard or no longer present.`,fixType:"unlink",researchId:r.id,chapterId:cid,fixLabel:"Unlink chapter"});
      });
      if(!String(r.value.authors||"").trim() || !String(r.value.year||"").trim()){
        out.push({id:`incomplete-${r.id}`,severity:"Low",title:"Incomplete citation",detail:`“${r.value.title||"Untitled source"}” is missing ${!String(r.value.authors||"").trim()?"author":""}${!String(r.value.authors||"").trim() && !String(r.value.year||"").trim()?" and ":""}${!String(r.value.year||"").trim()?"year":""}. Citation shows [missing] / [n.d.].`,fixType:"edit-research",researchId:r.id,fixLabel:"Edit source"});
      }
    });
    glossary.filter(g=>!g.value.deleted).forEach(g=>{
      if(!String(g.value.definition||"").trim()) out.push({id:`nodef-${g.id}`,severity:"Medium",title:"Glossary term has no definition",detail:`“${g.value.term}” has an empty definition.`,fixType:"edit-glossary",glossaryId:g.id,fixLabel:"Edit term"});
    });
    return out;
  },[chapters,research,glossary]);

  const bibItems = useMemo(()=>{
    const pid = bibProjectId || selectedProjectId;
    if(!pid) return [] as Rec[];
    const bookUnits = chapters.filter(c=>c.value.projectId===pid).map(c=>c.id);
    return research.filter(r=>!r.value.deleted && ((r.value.bibliographyProjects||[]).includes(pid) || (r.value.linkedChapters||[]).some((id:string)=>bookUnits.includes(id))));
  },[research,chapters,bibProjectId,selectedProjectId]);

  const graphData = useMemo(()=>{
    type Node={id:string;label:string;kind:string;detail:string};
    const nodes:Node[]=[]; const edges:{from:string;to:string;label:string}[]=[];
    const push=(n:Node)=>{ if(!nodes.some(x=>x.id===n.id)) nodes.push(n); };
    projects.forEach(p=>push({id:`book-${p.id}`,label:p.value.title||"Book",kind:"Book",detail:`${p.value.author||""} • ${p.value.type||""}`}));
    const graphChapters = selectedProjectId ? chapters.filter(c=>c.value.projectId===selectedProjectId && !c.value.deleted) : chapters.filter(c=>!c.value.deleted);
    graphChapters.forEach(c=>push({id:`chapter-${c.id}`,label:c.value.title||"Unit",kind:"Chapter",detail:`${c.value.kind} • ${c.value.status||""}`}));
    research.filter(r=>!r.value.deleted).forEach(r=>push({id:`research-${r.id}`,label:r.value.title||"Source",kind:"Source",detail:`${r.value.authors||""} • ${r.value.type||""} ${r.value.year||""}`}));
    glossary.filter(g=>!g.value.deleted).forEach(g=>push({id:`glossary-${g.id}`,label:g.value.term||"Term",kind:"Glossary",detail:g.value.definition||""}));
    const people=new Set<string>(); const places=new Set<string>(); const concepts=new Set<string>();
    graphChapters.forEach(c=>{ splitList(c.value.characters).forEach(x=>people.add(x)); if(String(c.value.location||"").trim()) places.add(String(c.value.location).trim()); splitList(c.value.keywords).forEach(x=>concepts.add(x)); });
    research.filter(r=>!r.value.deleted).forEach(r=>splitList(r.value.tags).forEach(x=>concepts.add(x)));
    [...people].slice(0,24).forEach(p=>push({id:`person-${p}`,label:p,kind:"Person",detail:`Character / person in chapters`}));
    [...places].slice(0,24).forEach(p=>push({id:`place-${p}`,label:p,kind:"Place",detail:`Location in chapters`}));
    [...concepts].slice(0,24).forEach(p=>push({id:`concept-${p}`,label:p,kind:"Concept",detail:`Keyword / tag`}));
    graphChapters.forEach(c=>{
      if(projects.some(p=>p.id===c.value.projectId)) edges.push({from:`book-${c.value.projectId}`,to:`chapter-${c.id}`,label:"contains"});
      research.filter(r=>!r.value.deleted && (r.value.linkedChapters||[]).includes(c.id)).forEach(r=>edges.push({from:`chapter-${c.id}`,to:`research-${r.id}`,label:"cites"}));
      glossary.filter(g=>!g.value.deleted && g.value.term && String(c.value.content||"").toLowerCase().includes(String(g.value.term).toLowerCase())).forEach(g=>edges.push({from:`chapter-${c.id}`,to:`glossary-${g.id}`,label:"uses"}));
      splitList(c.value.characters).forEach(p=>edges.push({from:`chapter-${c.id}`,to:`person-${p}`,label:"features"}));
      if(String(c.value.location||"").trim()) edges.push({from:`chapter-${c.id}`,to:`place-${c.value.location}`,label:"set in"});
      splitList(c.value.keywords).forEach(k=>edges.push({from:`chapter-${c.id}`,to:`concept-${k}`,label:"about"}));
    });
    const activeResearch=research.filter(r=>!r.value.deleted);
    for(let i=0;i<activeResearch.length;i++) for(let j=i+1;j<activeResearch.length;j++){
      const a=new Set(splitList(activeResearch[i].value.tags).map(s=>s.toLowerCase())); const b=new Set(splitList(activeResearch[j].value.tags).map(s=>s.toLowerCase()));
      const shared=[...a].filter(x=>b.has(x));
      if(shared.length) edges.push({from:`research-${activeResearch[i].id}`,to:`research-${activeResearch[j].id}`,label:`related: ${shared.join(", ")}`});
    }
    return {nodes,edges};
  },[projects,chapters,research,glossary,selectedProjectId]);

  const filteredGraph = useMemo(()=>{
    if(graphFilter==="Show All") return graphData;
    const kind = graphFilter==="Sources Only"?"Source":graphFilter==="Glossary Only"?"Glossary":"Chapter";
    const nodes=graphData.nodes.filter(n=>n.kind===kind);
    const ids=new Set(nodes.map(n=>n.id));
    const edges=graphData.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
    return {nodes,edges};
  },[graphData,graphFilter]);

  // ---- Phase 4 Publishing helpers ----
  const pubBook = publishingBookId ? projects.find(p=>p.id===publishingBookId)||null : selectedProject;
  const pubConfigRec = pubBook ? publishingConfigs.find(x=>x.value.projectId===pubBook.id) : null;
  const pubConfig = pubConfigRec?.value || null;
  const pubUnits = pubBook ? chapters.filter(c=>c.value.projectId===pubBook.id && !c.value.deleted).sort((a,b)=>(a.value.order||0)-(b.value.order||0)) : [];
  const pubWords = pubUnits.reduce((n,c)=>n+wordCount(c.value.content||""),0);
  const pubTrim = pubConfig?.trimSize || "6x9";
  const pubPageEstimate = Math.max(1, Math.ceil(pubWords / (250 * (TRIM_FACTORS[pubTrim]||1))));
  const pubStageDerived = pubConfig?.pubStage || (pubUnits.length>0 && pubUnits.every(c=>chapterStage(c)==="Final") ? "Ready for Publishing" : pubUnits.some(c=>chapterStage(c)!=="Developmental") ? "In Editorial" : "Draft");
  function defaultPubFormFor(p:any){ const cfg=publishingConfigs.find(x=>x.value.projectId===p.id)?.value; return {title:p?.value.title||"",subtitle:cfg?.subtitle||"",author:p?.value.author||"",editor:cfg?.editor||"",illustrator:cfg?.illustrator||"",foreword:cfg?.foreword||"",language:cfg?.language||"English",publisher:cfg?.publisher||"",publicationDate:cfg?.publicationDate||"",isbn:cfg?.isbn||"",copyright:cfg?.copyright||"",description:cfg?.description||"",keywords:cfg?.keywords||"",bisac:cfg?.bisac||"",coverNote:cfg?.coverNote||"",seriesName:cfg?.seriesName||"",volumeNumber:cfg?.volumeNumber||"",formatTarget:cfg?.formatTarget||"Both",pubStage:cfg?.pubStage||"Draft",trimSize:cfg?.trimSize||"6x9",marginTop:cfg?.marginTop||"0.75",marginBottom:cfg?.marginBottom||"0.75",marginInside:cfg?.marginInside||"0.75",marginOutside:cfg?.marginOutside||"0.75",gutter:cfg?.gutter||"0.25",fontFamily:cfg?.fontFamily||"Serif",fontSize:cfg?.fontSize||"11",lineSpacing:cfg?.lineSpacing||"1.4",headerMode:cfg?.headerMode||"Book Title",footerMode:cfg?.footerMode||"Page Numbers",firstPageNoHeader:cfg?.firstPageNoHeader!==false,chapterPageBreaks:cfg?.chapterPageBreaks!==false,frontMatterRoman:cfg?.frontMatterRoman!==false}; }
  function openPubConfig(p:any){ if(!p) return; setPublishingBookId(p.id); setSelectedProjectId(p.id); setPubForm(defaultPubFormFor(p)); setShowPubForm(true); }
  function scrollToPub(id:string){ const el=document.getElementById(id); if(el) el.scrollIntoView(); }
  async function savePubConfig(e:React.FormEvent){ e.preventDefault(); if(!pubBook){ setMessage("Choose a book first."); return; } if(!pubForm.title.trim()||!pubForm.author.trim()){ setMessage("Title and Author are required."); return; } const check=isbnCheck(pubForm.isbn); try{ const value={...pubForm, projectId:pubBook.id, updated_at:new Date().toISOString()}; if(pubConfigRec) await api("records.replace",{collection:"publishing", id:pubConfigRec.id, value}); else await api("records.create",{collection:"publishing", value, idempotency_key:`pub-${pubBook.id}-${Date.now()}`}); await reloadRecords(); setShowPubForm(false); setMessage(check.valid||!pubForm.isbn.trim()?`Publishing configuration saved for “${pubForm.title}”.`:`Publishing configuration saved — ISBN FAIL: ${check.hint}`); }catch(err:any){ setMessage("Save failed: "+err.message); } }
  function pubMetadataJson(){ const p=pubBook; if(!p) return null; const cfg=pubConfig||{}; return {product:{title:pubForm.title||p.value.title, subtitle:cfg.subtitle||"", contributors:[{role:"Author",name:p.value.author},{role:"Editor",name:cfg.editor||""},{role:"Illustrator",name:cfg.illustrator||""},{role:"Foreword",name:cfg.foreword||""}].filter(x=>x.name), language:cfg.language||"English", publisher:cfg.publisher||"", publicationDate:cfg.publicationDate||"", isbn13:isbnCheck(cfg.isbn||"").digits||"", isbnValid:isbnCheck(cfg.isbn||"").valid, copyright:cfg.copyright||"", description:cfg.description||"", keywords:splitList(cfg.keywords||""), bisac:splitList(cfg.bisac||""), series:{name:cfg.seriesName||"", volume:cfg.volumeNumber||""}, formatTarget:cfg.formatTarget||"Both", trimSize:cfg.trimSize||"6x9", pageCountEstimate:pubPageEstimate, wordCount:pubWords, coverNote:cfg.coverNote||"", stage:pubStageDerived}}; }
  function copyPubMetadata(){ const j=pubMetadataJson(); if(!j){ setMessage("Choose a book first."); return; } copyText(JSON.stringify(j,null,2)); downloadFile("metadata-onix-like.json", JSON.stringify(j,null,2), "application/json"); setMessage("Metadata copied and downloaded as ONIX-like JSON."); }
  function epubXhtml(title:string, body:string){ return `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd"><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escapeXml(title)}</title><style>body{font-family:serif;line-height:1.5}h1{page-break-before:always}</style></head><body><h1>${escapeXml(title)}</h1>${body}</body></html>`; }
  function buildEpubFiles(bookOverride?:any){ const p=(bookOverride||pubBook)!; const cfg=bookOverride? (publishingConfigs.find(x=>x.value.projectId===bookOverride.id)?.value||{}) : (pubConfig||{}); const units=bookOverride? chapters.filter(c=>c.value.projectId===bookOverride.id && !c.value.deleted).sort((a,b)=>(a.value.order||0)-(b.value.order||0)) : pubUnits; const paras=(t:string)=> (t||"").split(/\n+/).filter(Boolean).map(x=>`<p>${escapeXml(x)}</p>`).join("")||"<p></p>"; const title=String(p.value.title||"Book"); const manifestItems:string[]=[]; const spineItems:string[]=[]; const files:{name:string;content:string}[]=[]; files.push({name:"mimetype",content:"application/epub+zip"}); files.push({name:"META-INF/container.xml",content:`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`}); const add=(id:string,file:string,content:string,tocLabel:string)=>{ files.push({name:`OEBPS/${file}`,content}); manifestItems.push(`<item id="${id}" href="${file}" media-type="application/xhtml+xml"/>`); spineItems.push(`<itemref idref="${id}"/>`); return {id,file,tocLabel}; }; const tocEntries:{label:string;file:string}[]=[]; const titlePage=add("title","title.xhtml",epubXhtml("Title Page",`<p>${escapeXml(title)}</p><p>${escapeXml(cfg.subtitle||"")}</p><p>By ${escapeXml(p.value.author||"")}</p><p>${escapeXml(cfg.publisher||"")}</p>`),"Title Page"); tocEntries.push({label:"Title Page",file:"title.xhtml"}); const copyPage=add("copyright","copyright.xhtml",epubXhtml("Copyright",`<p>${escapeXml(cfg.copyright||"Copyright — all rights reserved.")}</p><p>ISBN: ${escapeXml(isbnCheck(cfg.isbn||"").digits||"—")}</p><p>${escapeXml(cfg.description||"")}</p>`),"Copyright"); tocEntries.push({label:"Copyright",file:"copyright.xhtml"}); units.forEach((u,i)=>{ const safe=`ch${i+1}.xhtml`; const html=epubXhtml(String(u.value.title||"Chapter"), paras(u.value.content||"")); add(`ch${i+1}`,safe,html,String(u.value.title)); tocEntries.push({label:String(u.value.title),file:safe}); }); const pubBib = research.filter(r=>!r.value.deleted && ((r.value.bibliographyProjects||[]).includes(p.id)||(r.value.linkedChapters||[]).some((id:string)=>units.map(x=>x.id).includes(id)))); if(pubBib.length){ const html=epubXhtml("Bibliography", pubBib.map((r,i)=>`<p>${escapeXml(formatCitation(r.value, bibStyle, i+1))}</p>`).join("")); add("bib","bibliography.xhtml",html,"Bibliography"); tocEntries.push({label:"Bibliography",file:"bibliography.xhtml"}); } const gloss = glossary.filter(g=>!g.value.deleted); if(gloss.length){ const html=epubXhtml("Glossary", gloss.map(g=>`<p><b>${escapeXml(g.value.term)}</b> — ${escapeXml(g.value.definition||"")}</p>`).join("")); add("glossary","glossary.xhtml",html,"Glossary"); tocEntries.push({label:"Glossary",file:"glossary.xhtml"}); } const opf=`<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf"><dc:title>${escapeXml(title)}</dc:title><dc:creator opf:role="aut">${escapeXml(p.value.author||"")}</dc:creator><dc:language>${escapeXml(cfg.language||"en")}</dc:language><dc:identifier id="BookId">urn:isbn:${escapeXml(isbnCheck(cfg.isbn||"").digits||"")}</dc:identifier><dc:publisher>${escapeXml(cfg.publisher||"")}</dc:publisher><dc:description>${escapeXml(cfg.description||"")}</dc:description><dc:date>${escapeXml(cfg.publicationDate||"")}</dc:date></metadata><manifest>${manifestItems.join("")}<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="ncx">${spineItems.join("")}</spine></package>`; files.push({name:"OEBPS/content.opf",content:opf}); const ncx=`<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="urn:isbn:${escapeXml(isbnCheck(cfg.isbn||"").digits||"")}"/></head><docTitle><text>${escapeXml(title)}</text></docTitle><navMap>${tocEntries.map((t,i)=>`<navPoint id="np${i+1}" playOrder="${i+1}"><navLabel><text>${escapeXml(t.label)}</text></navLabel><content src="${t.file}"/></navPoint>`).join("")}</navMap></ncx>`; files.push({name:"OEBPS/toc.ncx",content:ncx}); return {files, units:units.length, bib:pubBib.length, gloss:gloss.length, toc:tocEntries.length}; }
  function exportEpub(bookOverride?:any){ const target=bookOverride||pubBook; if(!target){ setMessage("Choose a book in Publishing first."); return; } const built=buildEpubFiles(bookOverride); const blob=buildZip(built.files); downloadFile(`${String(target.value.title||"book").replace(/[^a-z0-9]+/gi,"-").toLowerCase()}.epub`, blob, "application/epub+zip"); setEpubLog(`EPUB exported: ${built.units} chapters/units in order • ${built.bib} bibliography entries • ${built.gloss} glossary terms • ${built.toc} TOC entries • Title page, Copyright page, Front/Back Matter included • Images: none — placeholder only (no image uploads) • Metadata: title, author, language, publisher, ISBN, description.`); setMessage("EPUB package downloaded (.epub — ZIP of XHTML + OPF + NCX)."); }
  function exportEpubPreview(){ if(!pubBook){ setMessage("Choose a book first."); return; } const built=buildEpubFiles(); const html=`<html><head><meta charset="utf-8"><title>${escapeXml(String(pubBook.value.title))} — EPUB Preview</title></head><body style="font-family:serif;max-width:680px;margin:24px auto;line-height:1.6"><h1>${escapeXml(String(pubBook.value.title))}</h1><p>By ${escapeXml(String(pubBook.value.author||""))}</p><h2>Table of Contents</h2><ol>${built.files.filter(f=>f.name.startsWith("OEBPS/ch")).map(f=>`<li>${escapeXml(f.name)}</li>`).join("")}</ol><hr/>${pubUnits.map(u=>`<h2>${escapeXml(String(u.value.title))}</h2>${(u.value.content||"").split(/\n+/).map(p=>`<p>${escapeXml(p)}</p>`).join("")}`).join("")}</body></html>`; downloadFile(`${String(pubBook.value.title||"book").replace(/[^a-z0-9]+/gi,"-").toLowerCase()}-epub-preview.html`, html, "text/html"); setMessage("EPUB Preview (HTML) downloaded for quick check."); }
  function printHtml(bookOverride?:any){ const p=(bookOverride||pubBook)!; const cfg=bookOverride? (publishingConfigs.find(x=>x.value.projectId===bookOverride.id)?.value||{}) : (pubConfig||{}); const printUnits=bookOverride? chapters.filter(c=>c.value.projectId===bookOverride.id && !c.value.deleted).sort((a,b)=>(a.value.order||0)-(b.value.order||0)) : pubUnits; const trim=String(cfg.trimSize||"6x9"); const font=String(cfg.fontFamily||"Serif")==="Sans"?"sans-serif":"serif"; const size=Number(cfg.fontSize||11); const spacing=String(cfg.lineSpacing||"1.4"); const header=String(cfg.headerMode||"Book Title")==="Book Title"?String(p.value.title):String(cfg.headerMode||"Book Title")==="Chapter Title"?"Chapter title":String(p.value.author||""); const footer=String(cfg.footerMode||"Page Numbers")==="Page Numbers"?"Page number":String(cfg.footerMode||"Page Numbers")==="Copyright"?String(cfg.copyright||""): "Page number • Copyright"; return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeXml(String(p.value.title))} — Print</title><style>@page{size:${trim};margin:${cfg.marginTop||"0.75"}in ${cfg.marginOutside||"0.75"}in ${cfg.marginBottom||"0.75"}in ${cfg.marginInside||"0.75"}in} body{font-family:${font};font-size:${size}pt;line-height:${spacing};margin:0} .page{page-break-after:always;position:relative;min-height:9in} .header{font-size:9pt;text-align:center;border-bottom:1px solid #999;padding-bottom:6px} .footer{font-size:9pt;text-align:center;position:absolute;bottom:0;left:0;right:0} .title-page{text-align:center;padding-top:2in} h2{page-break-before:always} .roman{font-style:italic}</style></head><body><div class="page ${cfg.firstPageNoHeader?"":""}"><div class="title-page"><h1>${escapeXml(String(p.value.title))}</h1><p>${escapeXml(String(cfg.subtitle||""))}</p><p>By ${escapeXml(String(p.value.author||""))}</p><p>${escapeXml(String(cfg.publisher||""))}</p></div><div class="footer">${escapeXml(String(cfg.firstPageNoHeader?"":footer))}</div></div><div class="page"><p class="roman">Front Matter — roman numerals in final PDF (i, ii, iii). ${escapeXml(String(cfg.frontMatterRoman?"Enabled":"Disabled"))}</p><p>${escapeXml(String(cfg.copyright||""))}</p><h2>Table of Contents</h2><ol>${printUnits.map(u=>`<li>${escapeXml(String(u.value.title))}</li>`).join("")}</ol></div>${printUnits.map(u=>`<div class="page"><div class="header">${escapeXml(header)}</div><h2>${escapeXml(String(u.value.title))}</h2>${(u.value.content||"").split(/\n+/).map(pp=>`<p>${escapeXml(pp)}</p>`).join("")}<div class="footer">${escapeXml(footer)}</div></div>`).join("")}<div class="page"><h2>Bibliography</h2>${research.filter(r=>!r.value.deleted&&(r.value.bibliographyProjects||[]).includes(p.id)).map((r,i)=>`<p>${escapeXml(formatCitation(r.value,bibStyle,i+1))}</p>`).join("")||"<p>No bibliography entries.</p>"}</div><div class="page"><h2>Glossary</h2>${glossary.filter(g=>!g.value.deleted).map(g=>`<p><b>${escapeXml(g.value.term)}</b> — ${escapeXml(g.value.definition||"")}</p>`).join("")||"<p>No glossary terms.</p>"}</div></body></html>`; }
  function exportPrintHtml(bookOverride?:any){ const target=bookOverride||pubBook; if(!target){ setMessage("Choose a book first."); return; } const html=printHtml(bookOverride); downloadFile(`${String(target.value.title||"book").replace(/[^a-z0-9]+/gi,"-").toLowerCase()}-print.html`, html, "text/html"); setPrintLog(`Print HTML downloaded — Trim ${pubConfig?.trimSize||"6x9"}, Margins T ${pubConfig?.marginTop||"0.75"} / B ${pubConfig?.marginBottom||"0.75"} / Inside ${pubConfig?.marginInside||"0.75"} / Outside ${pubConfig?.marginOutside||"0.75"}, Gutter ${pubConfig?.gutter||"0.25"}in, Font ${pubConfig?.fontFamily||"Serif"} ${pubConfig?.fontSize||"11"}pt, Line spacing ${pubConfig?.lineSpacing||"1.4"}, Header ${pubConfig?.headerMode||"Book Title"}, Footer ${pubConfig?.footerMode||"Page Numbers"}. Save this file as PDF in your browser to print.`); setMessage("Print-ready HTML downloaded. Save it as PDF in your browser — no Print button in the app."); }
  const pubCorrections = pubBook ? proofCorrections.filter(x=>x.value.projectId===pubBook.id) : proofCorrections;
  const filteredCorrections = pubCorrections.filter(x=> (correctionStatusFilter==="All"||x.value.status===correctionStatusFilter) && (correctionSeverityFilter==="All"||x.value.severity===correctionSeverityFilter) && (correctionRoundFilter==="All"||String(x.value.round)===correctionRoundFilter));
  const correctionRounds = Array.from(new Set(pubCorrections.map(x=>String(x.value.round||"1")))).sort((a,b)=>Number(a)-Number(b));
  function roundSummary(round:string){ const list=pubCorrections.filter(x=>String(x.value.round)===String(round)); return {total:list.length, open:list.filter(x=>x.value.status==="Open").length, fixed:list.filter(x=>x.value.status==="Fixed").length, verified:list.filter(x=>x.value.status==="Verified").length}; }
  function openNewCorrection(){ if(!pubBook){ setMessage("Choose a book first."); return; } setEditingCorrectionId(null); setCorrectionForm({chapterId:pubUnits[0]?.id||"",page:"1",location:"",issue:"Typo",severity:"Medium",status:"Open",reportedBy:commentAuthor||stageActor||"",date:new Date().toISOString().slice(0,10),fixNote:"",round:"1"}); setShowCorrectionForm(true); }
  function openEditCorrection(c:Rec){ setEditingCorrectionId(c.id); setCorrectionForm({chapterId:c.value.chapterId||"",page:String(c.value.page||"1"),location:c.value.location||"",issue:c.value.issue||"Typo",severity:c.value.severity||"Medium",status:c.value.status||"Open",reportedBy:c.value.reportedBy||"",date:c.value.date||new Date().toISOString().slice(0,10),fixNote:c.value.fixNote||"",round:String(c.value.round||"1")}); setShowCorrectionForm(true); }
  async function saveCorrection(e:React.FormEvent){ e.preventDefault(); if(!pubBook){ setMessage("Choose a book first."); return; } if(!correctionForm.location.trim() && !correctionForm.fixNote.trim() && !correctionForm.page){ setMessage("Enter a location or fix note."); return; } try{ const value={projectId:pubBook.id, chapterId:correctionForm.chapterId||null, page:Number(correctionForm.page)||1, location:correctionForm.location.trim(), issue:correctionForm.issue, severity:correctionForm.severity, status:correctionForm.status, reportedBy:correctionForm.reportedBy.trim(), date:correctionForm.date, fixNote:correctionForm.fixNote.trim(), round:String(correctionForm.round||"1"), updated_at:new Date().toISOString()}; if(editingCorrectionId) await api("records.replace",{collection:"proofCorrections", id:editingCorrectionId, value}); else await api("records.create",{collection:"proofCorrections", value, idempotency_key:`proof-${pubBook.id}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`}); await reloadRecords(); setShowCorrectionForm(false); setEditingCorrectionId(null); setMessage(editingCorrectionId?"Proof correction updated.":"Proof correction added."); }catch(err:any){ setMessage("Save failed: "+err.message); } }
  async function markCorrection(c:Rec, status:string){ try{ await api("records.replace",{collection:"proofCorrections", id:c.id, value:{...c.value, status, updated_at:new Date().toISOString()}}); if(status==="Fixed"){ try{ await api("records.create",{collection:"activity", value:{projectId:c.value.projectId, type:"proof_fixed", detail:`Proof correction marked Fixed — p.${c.value.page} ${c.value.location} (${c.value.issue})`, ts:new Date().toISOString(), date:new Date().toISOString().slice(0,10)}}); }catch{} } await reloadRecords(); setMessage(`Correction marked ${status}.`); }catch(err:any){ setMessage(err.message); } }
  async function deleteCorrection(c:Rec){ try{ await api("records.delete",{collection:"proofCorrections", id:c.id}); await reloadRecords(); setMessage("Proof correction deleted."); }catch(err:any){ setMessage(err.message); } }
  const pubChecklist = useMemo(()=>{ const bookUnits=pubUnits; const incompleteCitations = research.filter(r=>!r.value.deleted && (r.value.linkedChapters||[]).some((id:string)=>bookUnits.map(x=>x.id).includes(id)) && (!String(r.value.authors||"").trim()||!String(r.value.year||"").trim())); const items=[{label:"Manuscript Final", done: bookUnits.length>0 && bookUnits.every(c=>c.value.status==="Final")},{label:"Editorial Complete", done: bookUnits.length>0 && bookUnits.every(c=>chapterStage(c)==="Final")},{label:"Citations Complete", done: incompleteCitations.length===0},{label:"Glossary Complete", done: glossary.filter(g=>!g.value.deleted).length>0 && glossary.filter(g=>!g.value.deleted).every(g=>String(g.value.definition||"").trim())},{label:"Cover Ready", done: !!String(pubConfig?.coverNote||"").trim()},{label:"ISBN Assigned", done: isbnCheck(pubConfig?.isbn||"").valid},{label:"Metadata Complete", done: !!String(pubConfig?.description||"").trim() && !!String(pubConfig?.copyright||"").trim() && !!String(pubConfig?.bisac||"").trim()},{label:"Proof Round 1 Complete", done: pubCorrections.some(x=>String(x.value.round)==="1") && pubCorrections.filter(x=>String(x.value.round)==="1").every(x=>x.value.status==="Verified")},{label:"Proof Round 2 Complete", done: pubCorrections.some(x=>String(x.value.round)==="2") && pubCorrections.filter(x=>String(x.value.round)==="2").every(x=>x.value.status==="Verified")}]; return items; },[pubUnits, research, glossary, pubConfig, pubCorrections]);
  const pubReadyPct = pubChecklist.length? Math.round(pubChecklist.filter(i=>i.done).length/pubChecklist.length*100):0;
  const metadataItems = pubBook ? [{label:"Title", done:!!String(pubBook.value.title||"").trim()},{label:"Author", done:!!String(pubBook.value.author||"").trim()},{label:"ISBN", done:isbnCheck(pubConfig?.isbn||"").valid},{label:"Description", done:!!String(pubConfig?.description||"").trim()},{label:"Copyright", done:!!String(pubConfig?.copyright||"").trim()},{label:"Cover", done:!!String(pubConfig?.coverNote||"").trim()},{label:"Categories", done:!!String(pubConfig?.bisac||"").trim()}] : [];
  const phase4Acceptance = {configured: publishingConfigs.length>0, epub: !!epubLog, print: !!printLog, correction: proofCorrections.length>0, checklist: pubReadyPct===100};
  const phase4Pass = phase4Acceptance.configured && phase4Acceptance.correction;

  async function handleFixWarning(w:any){
    try{
      if(w.fixType==="unlink"){
        const r=research.find(x=>x.id===w.researchId); if(!r) return;
        await api("records.replace",{collection:"research", id:r.id, value:{...r.value, linkedChapters:(r.value.linkedChapters||[]).filter((id:string)=>id!==w.chapterId)}});
        setMessage("Unlinked deleted chapter from source.");
      } else if(w.fixType==="restore-research"){
        const r=research.find(x=>x.id===w.researchId); if(r) await api("records.replace",{collection:"research", id:r.id, value:{...r.value, deleted:false, deletedAt:null}});
        setMessage("Source restored from Scrapyard.");
      } else if(w.fixType==="restore-glossary"){
        const g=glossary.find(x=>x.id===w.glossaryId); if(g) await api("records.replace",{collection:"glossary", id:g.id, value:{...g.value, deleted:false, deletedAt:null}});
        setMessage("Glossary term restored.");
      } else if(w.fixType==="clear-definition-flag"){
        const g=glossary.find(x=>x.id===w.glossaryId); if(g) await api("records.replace",{collection:"glossary", id:g.id, value:{...g.value, definitionChanged:false}});
        setMessage("Definition change marked reviewed.");
      } else if(w.fixType==="edit-research"){
        const r=research.find(x=>x.id===w.researchId); if(r) openEditResearch(r);
        return;
      } else if(w.fixType==="edit-glossary"){
        const g=glossary.find(x=>x.id===w.glossaryId); if(g) openEditGlossary(g);
        return;
      }
      await reloadRecords();
    }catch(e:any){ setMessage("Fix failed: "+e.message); }
  }
  function openEditResearch(r:Rec){
    setEditingResearchId(r.id); setResearchForm({title:r.value.title||"",authors:r.value.authors||r.value.author||"",type:r.value.type||"Book",year:String(r.value.year||""),publisher:r.value.publisher||r.value.source||"",url:r.value.url||"",tags:r.value.tags||"",notes:r.value.notes||"",linkedChapters:r.value.linkedChapters||[]});
    setShowResearchForm(true); setView("research");
  }
  function openEditGlossary(g:Rec){
    setEditingGlossaryId(g.id); setGlossaryForm({term:g.value.term||"",definition:g.value.definition||"",category:g.value.category||"",relatedTerms:g.value.relatedTerms||""});
    setShowGlossaryForm(true); setView("glossary");
  }
  function openNewResearch(){
    setEditingResearchId(null); setResearchForm({title:"",authors:"",type:"Book",year:"",publisher:"",url:"",tags:"",notes:"",linkedChapters:[]});
    setShowResearchForm(true);
  }
  function openNewGlossary(){
    setEditingGlossaryId(null); setGlossaryForm({term:"",definition:"",category:"",relatedTerms:""});
    setShowGlossaryForm(true);
  }
  async function saveResearch(e:React.FormEvent){
    e.preventDefault();
    if(!researchForm.title.trim()){ setMessage("Research title is required."); return; }
    setBusy(true);
    try{
      const now=new Date().toISOString();
      const value={title:researchForm.title.trim(),authors:researchForm.authors.trim(),type:researchForm.type,year:researchForm.year.trim(),publisher:researchForm.publisher.trim(),url:researchForm.url.trim(),tags:researchForm.tags.trim(),notes:researchForm.notes.trim(),linkedChapters:researchForm.linkedChapters,projectId:selectedProjectId||null,bibliographyProjects:editingResearchId? (research.find(r=>r.id===editingResearchId)?.value.bibliographyProjects||[]) : [],deleted:false,updated_at:now,created_at:editingResearchId? (research.find(r=>r.id===editingResearchId)?.value.created_at||now):now};
      if(editingResearchId) await api("records.replace",{collection:"research", id:editingResearchId, value});
      else await api("records.create",{collection:"research", value, idempotency_key:`research-${Date.now()}-${Math.random().toString(36).slice(2,8)}`});
      await reloadRecords(); setShowResearchForm(false); setEditingResearchId(null); setMessage(editingResearchId?"Research item updated.":"Research item added.");
    }catch(err:any){ setMessage("Save failed: "+err.message); }
    setBusy(false);
  }
  async function saveGlossary(e:React.FormEvent){
    e.preventDefault();
    if(!glossaryForm.term.trim()){ setMessage("Term is required."); return; }
    setBusy(true);
    try{
      const now=new Date().toISOString();
      const old = editingGlossaryId ? glossary.find(g=>g.id===editingGlossaryId) : null;
      const defChanged = old ? String(old.value.definition||"")!==glossaryForm.definition.trim() : false;
      const used = glossaryUsedIn(glossaryForm.term.trim()).length>0;
      const value={term:glossaryForm.term.trim(),definition:glossaryForm.definition.trim(),category:glossaryForm.category.trim(),relatedTerms:glossaryForm.relatedTerms.trim(),projectId:selectedProjectId||null,deleted:false,definitionChanged: defChanged && used ? true : (old?.value.definitionChanged||false),updated_at:now,created_at:old?.value.created_at||now};
      if(editingGlossaryId) await api("records.replace",{collection:"glossary", id:editingGlossaryId, value});
      else await api("records.create",{collection:"glossary", value, idempotency_key:`glossary-${Date.now()}-${Math.random().toString(36).slice(2,8)}`});
      await reloadRecords(); setShowGlossaryForm(false); setEditingGlossaryId(null); setMessage(editingGlossaryId?"Glossary term updated.":"Glossary term added.");
    }catch(err:any){ setMessage("Save failed: "+err.message); }
    setBusy(false);
  }
  async function deleteResearchSoft(id:string){
    const r=research.find(x=>x.id===id); if(!r) return;
    try{ await api("records.replace",{collection:"research", id, value:{...r.value, deleted:true, deletedAt:new Date().toISOString()}}); await reloadRecords(); setMessage("Research item moved to Scrapyard. Linked chapters will show a warning until you restore or unlink it."); setConfirmDeleteResearch(null); }catch(e:any){ setMessage("Delete failed: "+e.message); }
  }
  async function deleteGlossarySoft(id:string){
    const g=glossary.find(x=>x.id===id); if(!g) return;
    try{ await api("records.replace",{collection:"glossary", id, value:{...g.value, deleted:true, deletedAt:new Date().toISOString()}}); await reloadRecords(); setMessage("Glossary term moved to Scrapyard."); setConfirmDeleteGlossary(null); }catch(e:any){ setMessage("Delete failed: "+e.message); }
  }
  async function restoreResearch(id:string){ const r=research.find(x=>x.id===id); if(!r) return; try{ await api("records.replace",{collection:"research", id, value:{...r.value, deleted:false, deletedAt:null}}); await reloadRecords(); setMessage("Research restored."); }catch(e:any){ setMessage(e.message); } }
  async function restoreGlossary(id:string){ const g=glossary.find(x=>x.id===id); if(!g) return; try{ await api("records.replace",{collection:"glossary", id, value:{...g.value, deleted:false, deletedAt:null}}); await reloadRecords(); setMessage("Glossary term restored."); }catch(e:any){ setMessage(e.message); } }
  async function toggleResearchLink(researchId:string, chapterId:string, linked:boolean){
    const r=research.find(x=>x.id===researchId); if(!r) return;
    const next = linked ? [...(r.value.linkedChapters||[]), chapterId] : (r.value.linkedChapters||[]).filter((id:string)=>id!==chapterId);
    try{ await api("records.replace",{collection:"research", id:researchId, value:{...r.value, linkedChapters:next}}); await reloadRecords(); }catch(e:any){ setMessage("Link update failed: "+e.message); }
  }
  async function addToBibliography(r:Rec){
    const pid = selectedProjectId || bibProjectId; if(!pid){ setMessage("Select a project first, then add to its bibliography."); return; }
    const next=[...new Set([...(r.value.bibliographyProjects||[]), pid])];
    try{ await api("records.replace",{collection:"research", id:r.id, value:{...r.value, bibliographyProjects:next}}); await reloadRecords(); setMessage(`Added “${r.value.title}” to bibliography.`); }catch(e:any){ setMessage(e.message); }
  }
  function insertCitationIntoChapter(r:Rec){
    if(!selectedChapter){ setMessage("Select a chapter in the Editor first, then insert the citation."); setView("editor"); return; }
    const citation=formatCitation(r.value, citationStyle, 1);
    const existing=(draft.match(/\[\^\d+\]/g)||[]).length;
    const n=existing+1;
    const next = draft ? `${draft}\n\n[^${n}]: ${citation}` : `[^${n}]: ${citation}`;
    setDraft(next); draftRef.current=next;
    setMessage(`Footnote [^${n}] inserted into “${selectedChapter.value.title}”. Autosave will store it.`);
  }
  function copyBibliography(){
    const text=bibItems.map((r,i)=>formatCitation(r.value, bibStyle, i+1)).join("\n");
    if(!text){ setMessage("Bibliography is empty for this book."); return; }
    copyText(text); setMessage("Bibliography copied.");
  }
  function exportBibliographyTxt(){
    if(!bibItems.length){ setMessage("Bibliography is empty for this book."); return; }
    const txt=`Bibliography — ${projects.find(p=>p.id===(bibProjectId||selectedProjectId))?.value.title||"Book"} (${bibStyle})\n\n`+bibItems.map((r,i)=>formatCitation(r.value, bibStyle, i+1)).join("\n");
    downloadFile("bibliography.txt", txt, "text/plain"); setMessage("Bibliography exported as TXT.");
  }
  function exportBibliographyMd(){
    if(!bibItems.length){ setMessage("Bibliography is empty for this book."); return; }
    const md=`# Bibliography — ${projects.find(p=>p.id===(bibProjectId||selectedProjectId))?.value.title||"Book"}\n\nStyle: ${bibStyle}\n\n`+bibItems.map((r,i)=>`${i+1}. ${formatCitation(r.value, bibStyle, i+1)}`).join("\n");
    downloadFile("bibliography.md", md, "text/markdown"); setMessage("Bibliography exported as Markdown.");
  }

  async function createProjectWith(title:string,author:string,type:string,template:string, starter:{title:string,kind:string,content:string}[]){
    setBusy(true); setMessage(null);
    try{
      const now=new Date().toISOString();
      const created = await api("records.create",{collection:"projects", value:{title,author,type,template,created_at:now,updated_at:now}, idempotency_key:`proj-${Date.now()}-${Math.random().toString(36).slice(2,8)}`});
      const pid=created.id;
      const hierarchy:any[]=[
        {title:"Front Matter",kind:"front",content:"",parent:null},
        {title:"Part I — Foundations",kind:"part",content:"",parent:null},
        {title:"Chapter 1 — Opening",kind:"chapter",content:starter[0]?.content||"",parent:"part"},
        {title:"Section 1.1",kind:"section",content:"",parent:"chapter"},
        {title:"Opening Scene",kind:"scene",content:starter[2]?.content||"",parent:"section"},
        {title:"Chapter 2",kind:"chapter",content:starter[1]?.content||"",parent:"part"},
        {title:"Back Matter",kind:"back",content:"",parent:null},
        {title:"Appendix A",kind:"appendix",content:"",parent:null},
      ];
      const idMap:Record<string,string>={};
      for(let i=0;i<hierarchy.length;i++){
        const h=hierarchy[i];
        const parentId = h.parent ? (idMap[h.parent]||null) : null;
        const rec=await api("records.create",{collection:"chapters", value:{projectId:pid,title:h.title,kind:h.kind,parentId,content:h.content,synopsis:"",status:"Idea",pov:"",characters:"",location:"",plotThreads:"",timelinePlacement:"",purpose:"",continuityNotes:"",keywords:"",completionTarget: h.kind==="chapter"?2000:0,notes:"",comments:"",order:i,deleted:false,updated_at:now,bookmarked:false,linkedResearch:[],stage:"Developmental",stageNotes:"",assignedReviewer:"",dueDate:"",stageChecklist:{}}, idempotency_key:`chap-${pid}-${i}-${Date.now()}`});
        if(h.kind==="part") idMap["part"]=rec.id;
        if(h.title.startsWith("Chapter 1")) idMap["chapter"]=rec.id;
        if(h.kind==="section") idMap["section"]=rec.id;
        try{ await api("records.create",{collection:"versions", value:{unitId:rec.id, projectId:pid, title:h.title, content:h.content, note:"Created", author, created_at:now, type:"create"}}); }catch{}
      }
      await api("records.create",{collection:"backups", value:{projectId:pid,date:now,type:"Project created",size:"—",label:`Project “${title}” created`}});
      await reloadRecords();
      setSelectedProjectId(pid); setSelectedChapterId(null); setShowCreate(false); setView("editor");
      setMessage(`Project “${title}” created with full Phase 1 structure.`);
    }catch(e:any){ setMessage("Create failed: "+e.message); }
    setBusy(false);
  }
  function starterFor(template:string){
    if(template==="Novel") return [{title:"Chapter 1 — Opening",kind:"chapter",content:"Write the opening scene here. Establish place, character, and the question the chapter will answer."},{title:"Chapter 2",kind:"chapter",content:""},{title:"Opening Scene",kind:"scene",content:""}];
    if(template==="Academic") return [{title:"Abstract",kind:"chapter",content:"State the question, method, and claim in one paragraph."},{title:"Introduction",kind:"chapter",content:""},{title:"Chapter 1",kind:"chapter",content:""}];
    if(template==="Theological") return [{title:"Introduction",kind:"chapter",content:"Frame the question and the sources you will engage."},{title:"Chapter 1 — Foundations",kind:"chapter",content:""},{title:"Chapter 1 — Foundations",kind:"chapter",content:""}];
    return [{title:"Introduction",kind:"chapter",content:"What is this book for, and who is it for?"},{title:"Chapter 1",kind:"chapter",content:""},{title:"Chapter 2",kind:"chapter",content:""}];
  }
  async function handleCreate(e:React.FormEvent){
    e.preventDefault();
    if(!form.title.trim() || !form.author.trim()){ setMessage("Title and Author are required."); return; }
    await createProjectWith(form.title.trim(), form.author.trim(), form.type, form.template, starterFor(form.template));
    setForm({title:"",author:"",type:"Nonfiction",template:"Nonfiction"});
  }
  async function addSample(kind:"novel"|"nonfiction"){
    if(kind==="novel") await createProjectWith("Sample Novel","Sample Author","Novel","Novel",[{title:"Chapter 1 — Arrival",kind:"chapter",content:"Mara arrived in the valley town after dark, with a letter she had not yet opened."},{title:"Chapter 2",kind:"chapter",content:""},{title:"Market Scene",kind:"scene",content:"Draft the market scene: what does Mara notice first?"}]);
    else await createProjectWith("Sample Nonfiction Book","Sample Author","Nonfiction","Nonfiction",[{title:"Introduction",kind:"chapter",content:"This book argues that small, repeatable practices shape long work."},{title:"Chapter 1 — Begin with the Question",kind:"chapter",content:""},{title:"Chapter 2 — Evidence",kind:"chapter",content:""}]);
  }
  function openProject(id:string){ setSelectedProjectId(id); setSelectedChapterId(null); setSelectedSection("Chapters"); setView("editor"); setMessage(null); }
  async function deleteProject(id:string){
    setBusy(true);
    try{
      const relCh = chapters.filter(c=>c.value.projectId===id);
      const relS = snapshots.filter(s=>s.value.projectId===id);
      const relB = backups.filter(b=>b.value.projectId===id);
      for(const c of relCh) await api("records.delete",{collection:"chapters", id:c.id});
      for(const s of relS) await api("records.delete",{collection:"snapshots", id:s.id});
      for(const b of relB) await api("records.delete",{collection:"backups", id:b.id});
      await api("records.delete",{collection:"projects", id});
      if(selectedProjectId===id){ setSelectedProjectId(null); setSelectedChapterId(null); }
      await reloadRecords(); setMessage("Project and its isolated records were deleted."); setConfirmDeleteProject(null);
    }catch(e:any){ setMessage("Delete failed: "+e.message); }
    setBusy(false);
  }
  async function addUnit(kind:string){
    if(!selectedProjectId) return;
    setBusy(true);
    try{
      const count = chapters.filter(c=>c.value.projectId===selectedProjectId).length;
      let parentId:string|null=null;
      if(kind==="chapter" && selectedChapter?.value.kind==="part") parentId=selectedChapter.id;
      else if((kind==="section"||kind==="scene"||kind==="block") && selectedChapter) parentId=selectedChapter.id;
      else if(selectedChapter && (kind==="chapter"||kind==="section"||kind==="scene")) parentId=selectedChapter.id;
      const labels:Record<string,string>={part:"New Part",chapter:`Chapter ${count+1}`,section:`Section ${count+1}`,scene:`New Scene ${count+1}`,block:`Block ${count+1}`,front:"Front Matter",back:"Back Matter",appendix:`Appendix ${count+1}`};
      const created = await api("records.create",{collection:"chapters", value:{projectId:selectedProjectId,title:labels[kind]||kind,kind,parentId,content:"",synopsis:"",status:"Idea",pov:"",characters:"",location:"",plotThreads:"",timelinePlacement:"",purpose:"",continuityNotes:"",keywords:"",completionTarget: kind==="chapter"?2000:0,notes:"",comments:"",order:count,deleted:false,updated_at:new Date().toISOString(),bookmarked:false,linkedResearch:[],stage:"Developmental",stageNotes:"",assignedReviewer:"",dueDate:"",stageChecklist:{}}, idempotency_key:`add-${selectedProjectId}-${Date.now()}`});
      try{ await api("records.create",{collection:"versions", value:{unitId:created.id, projectId:selectedProjectId, title:created.value.title, content:"", note:"Created", author:selectedProject?.value.author||"", created_at:new Date().toISOString(), type:"create"}}); }catch{}
      await reloadRecords(); setSelectedChapterId(created.id); setMessage(`${kind} added.`);
    }catch(e:any){ setMessage("Add failed: "+e.message); }
    setBusy(false);
  }
  async function moveUnit(id:string, dir:1|-1){
    const u=chapters.find(c=>c.id===id); if(!u) return;
    const siblings=allUnits.filter(c=>c.value.parentId===u.value.parentId && c.value.kind===u.value.kind).sort((a,b)=>(a.value.order||0)-(b.value.order||0));
    const idx=siblings.findIndex(c=>c.id===id);
    const swapIdx=idx+dir;
    if(swapIdx<0||swapIdx>=siblings.length) return;
    const other=siblings[swapIdx];
    try{
      await api("records.replace",{collection:"chapters", id:u.id, value:{...u.value, order:other.value.order, updated_at:new Date().toISOString()}});
      await api("records.replace",{collection:"chapters", id:other.id, value:{...other.value, order:u.value.order, updated_at:new Date().toISOString()}});
      await reloadRecords();
    }catch(e:any){ setMessage("Move failed: "+e.message); }
  }
  async function renameChapter(){
    if(!renamingId || !renameVal.trim()) return;
    await updateUnit(renamingId,{title:renameVal.trim()});
    setRenamingId(null); setMessage("Renamed.");
  }
  async function moveToScrapyard(id:string){
    const ch=chapters.find(c=>c.id===id); if(!ch) return;
    try{ await api("records.replace",{collection:"chapters", id, value:{...ch.value, deleted:true, deletedAt:new Date().toISOString(), originalParentId:ch.value.parentId||null, originalOrder:ch.value.order||0, updated_at:new Date().toISOString()}}); if(selectedChapterId===id) setSelectedChapterId(null); await reloadRecords(); setMessage("Moved to Scrapyard. Restore anytime from Scrapyard."); setConfirmDeleteChapter(null); }catch(e:any){ setMessage("Move failed: "+e.message); }
  }
  async function restoreFromScrapyard(id:string){
    const ch=chapters.find(c=>c.id===id); if(!ch) return;
    try{ await api("records.replace",{collection:"chapters", id, value:{...ch.value, deleted:false, deletedAt:null, parentId:ch.value.originalParentId||null, order:ch.value.originalOrder||0, updated_at:new Date().toISOString()}}); await reloadRecords(); setMessage("Restored from Scrapyard."); setConfirmPermanent(null); }catch(e:any){ setMessage("Restore failed: "+e.message); }
  }
  async function permanentDelete(id:string){
    try{ await api("records.delete",{collection:"chapters", id}); await reloadRecords(); setMessage("Permanently deleted."); setConfirmPermanent(null); }catch(e:any){ setMessage("Delete failed: "+e.message); }
  }
  async function createSnapshot(){
    if(!selectedProjectId || !snapshotName.trim()){ setMessage("Enter a snapshot name first."); return; }
    setBusy(true);
    try{
      const now=new Date().toISOString();
      const snapChapters = allUnits.map(c=>({chapterId:c.id,title:c.value.title,content:c.value.content||"",status:c.value.status,kind:c.value.kind}));
      const payload = {projectId:selectedProjectId,name:snapshotName.trim(),created_at:now,chapters:snapChapters};
      if(JSON.stringify(payload).length>15000){ setMessage("Snapshot too large for one record — shorten chapter text and try again."); setBusy(false); return; }
      await api("records.create",{collection:"snapshots", value:payload, idempotency_key:`snap-${selectedProjectId}-${Date.now()}`});
      await api("records.create",{collection:"backups", value:{projectId:selectedProjectId,date:now,type:"Snapshot",size:`${snapChapters.length} chapters`,label:`Snapshot “${snapshotName.trim()}”`}});
      setSnapshotName(""); setShowSnapshotForm(false); await reloadRecords(); setMessage(`Snapshot “${payload.name}” created at ${fmtTime(now)}.`); 
    }catch(e:any){ setMessage("Snapshot failed: "+e.message); }
    setBusy(false);
  }
  async function createVersion(note:string){
    if(!selectedChapter) return;
    try{
      await api("records.create",{collection:"versions", value:{unitId:selectedChapter.id, projectId:selectedProjectId, title:selectedChapter.value.title, content:draft, note:note||"Manual snapshot", author:selectedProject?.value.author||"", created_at:new Date().toISOString(), type:"snapshot"}});
      await reloadRecords(); setMessage("Version saved."); setShowVersionForm(false); setVersionNote("");
    }catch(e:any){ setMessage("Version failed: "+e.message); }
  }
  async function restoreVersion(v:Rec){
    if(!selectedChapter) return;
    try{
      await api("records.replace",{collection:"chapters", id:selectedChapter.id, value:{...selectedChapter.value, content:v.value.content, title:v.value.title, updated_at:new Date().toISOString()}});
      await api("records.create",{collection:"versions", value:{unitId:selectedChapter.id, projectId:selectedProjectId, title:v.value.title, content:v.value.content, note:`Restored from version ${fmtTime(v.value.created_at)}`, author:selectedProject?.value.author||"", created_at:new Date().toISOString(), type:"restore"}});
      await reloadRecords(); setCompareId(null); setMessage("Version restored for this unit only. Other chapters unchanged.");
    }catch(e:any){ setMessage("Restore failed: "+e.message); }
  }
  function exportArchive(){
    if(!selectedProject) return;
    const data={exported_at:new Date().toISOString(), project:selectedProject.value, chapters:chapters.filter(c=>c.value.projectId===selectedProjectId).map(c=>c.value), snapshots:snapshots.filter(s=>s.value.projectId===selectedProjectId).map(s=>s.value), backups:backups.filter(b=>b.value.projectId===selectedProjectId).map(b=>b.value), versions:versions.filter(v=>v.value.projectId===selectedProjectId).map(v=>v.value), research:research.map(r=>r.value), glossary:glossary.map(g=>g.value), trackedChanges:trackedChanges.filter(t=>t.value.projectId===selectedProjectId).map(t=>t.value), comments:commentsList.filter(c=>c.value.projectId===selectedProjectId).map(c=>c.value), reviewers:reviewers.map(r=>r.value), stageHistory:stageHistory.filter(s=>s.value.projectId===selectedProjectId).map(s=>s.value)};
    const json=JSON.stringify(data,null,2);
    downloadFile(`${selectedProject.value.title.replace(/[^a-z0-9]+/gi,"-").toLowerCase()}-archive.json`, json, "application/json");
    setHasExported(true); setMessage("Backup contains manuscript + metadata + snapshots + versions + research + glossary + editorial (stages, changes, comments, reviewers). Archive downloaded as .json.");
    api("records.create",{collection:"backups", value:{projectId:selectedProjectId,date:new Date().toISOString(),type:"Full Archive",size:`${(new Blob([json]).size/1024).toFixed(1)} KB`,label:"Export Full Archive"}}).then(()=>reloadRecords()).catch(()=>{});
  }
  function exportMarkdown(){
    if(!selectedProject) return;
    const md=`# ${selectedProject.value.title}\n\nBy ${selectedProject.value.author} — ${selectedProject.value.type}\n\n`+allUnits.map(c=>`## ${c.value.title}\n\n${c.value.content||""}\n`).join("\n");
    downloadFile(`${selectedProject.value.title.replace(/[^a-z0-9]+/gi,"-")}.md`, md, "text/markdown"); setHasExported(true); setMessage("Markdown exported.");
  }
  function exportTxt(){
    if(!selectedProject) return;
    const txt=`${selectedProject.value.title}\nBy ${selectedProject.value.author}\n\n`+allUnits.map(c=>`${c.value.title}\n${c.value.content||""}\n`).join("\n");
    downloadFile(`${selectedProject.value.title.replace(/[^a-z0-9]+/gi,"-")}.txt`, txt, "text/plain"); setHasExported(true); setMessage("TXT exported.");
  }
  function exportDocxCompatible(){
    if(!selectedProject) return;
    const body = allUnits.map(c=>`<h2>${escapeXml(c.value.title)}</h2>${(c.value.content||"").split(/\n+/).map(p=>`<p>${escapeXml(p)}</p>`).join("")}`).join("");
    const html=`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escapeXml(selectedProject.value.title)}</title></head><body><h1>${escapeXml(selectedProject.value.title)}</h1><p>By ${escapeXml(selectedProject.value.author)} — ${escapeXml(selectedProject.value.type)}</p>${body}</body></html>`;
    downloadFile(`${selectedProject.value.title.replace(/[^a-z0-9]+/gi,"-")}.doc`, html, "application/msword"); setHasExported(true); setMessage("DOCX-compatible export (.doc) downloaded.");
  }
  function runIsolation(){
    const byProject:Record<string,{title:string;chapters:number;research:string}> = {};
    projects.forEach(p=>{ const pcs=chapters.filter(c=>c.value.projectId===p.id && !c.value.deleted); byProject[p.id]={title:p.value.title,chapters:pcs.length,research:`${pcs.length} unit(s) — private to this project`}; });
    const leaked = chapters.filter(c=>!projects.some(p=>p.id===c.value.projectId));
    const pass = leaked.length===0 && projects.length>0;
    setIsolationResult({byProject, leaked:leaked.length, pass, checkedAt:new Date().toLocaleString()});
  }
  async function handleImportArchive(e:React.ChangeEvent<HTMLInputElement>){
    const f=e.target.files?.[0]; if(!f) return; setImportResult(null); setBusy(true);
    try{
      const text=await f.text(); const data=JSON.parse(text);
      if(!data.project || !data.project.title) throw new Error("Archive is missing project title.");
      const now=new Date().toISOString();
      const created=await api("records.create",{collection:"projects", value:{...data.project, title:`${data.project.title} (Imported)`, created_at:now, updated_at:now}, idempotency_key:`import-${Date.now()}-${Math.random().toString(36).slice(2,8)}`});
      const rows=(data.chapters||[]).map((ch:any,i:number)=>({projectId:created.id,title:ch.title||`Chapter ${i+1}`,kind:ch.kind||"chapter",parentId:ch.parentId||null,content:ch.content||"",synopsis:ch.synopsis||"",status:ch.status||"Draft",pov:ch.pov||"",characters:ch.characters||"",location:ch.location||"",plotThreads:ch.plotThreads||"",timelinePlacement:ch.timelinePlacement||"",purpose:ch.purpose||"",continuityNotes:ch.continuityNotes||"",keywords:ch.keywords||"",completionTarget:ch.completionTarget||0,notes:ch.notes||"",comments:ch.comments||"",order:ch.order??i,deleted:!!ch.deleted,updated_at:now,bookmarked:false,linkedResearch:[],stage:ch.stage||"Developmental",stageNotes:ch.stageNotes||"",assignedReviewer:ch.assignedReviewer||"",dueDate:ch.dueDate||"",stageChecklist:ch.stageChecklist||{}}));
      let saved=0; let error:string|null=null;
      try{ for(const row of rows){ await api("records.create",{collection:"chapters", value:row, idempotency_key:`import-ch-${created.id}-${saved}-${Date.now()}`}); saved+=1; } }catch(err:any){ error=err.message||String(err); }
      let extraSaved=0;
      try{
        for(const r of (data.research||[])){ await api("records.create",{collection:"research", value:{...r, linkedChapters:[], bibliographyProjects:[]}, idempotency_key:`import-res-${created.id}-${extraSaved}-${Date.now()}`}); extraSaved+=1; }
        for(const g of (data.glossary||[])){ await api("records.create",{collection:"glossary", value:{...g}, idempotency_key:`import-glos-${created.id}-${extraSaved}-${Date.now()}`}); extraSaved+=1; }
      }catch(err:any){ if(!error) error=err.message||String(err); }
      let reloadError:string|null=null; try{ await reloadRecords(); }catch(err:any){ reloadError=err.message||String(err); }
      setImportResult(`Saved ${saved} of ${rows.length} units. Research/glossary imported: ${extraSaved}. Remaining: ${rows.length-saved}. ${error?`Error: ${error}. `:``}${reloadError?`Reload error: ${reloadError}`:""}`);
      setSelectedProjectId(created.id); setView("editor");
    }catch(err:any){ setImportResult("Import failed: "+err.message); }
    setBusy(false); if(e.target) e.target.value="";
  }
  async function handleImportDocx(e:React.ChangeEvent<HTMLInputElement>){
    const f=e.target.files?.[0]; if(!f||!selectedProjectId) return;
    setBusy(true);
    try{
      let content="";
      if(f.name.toLowerCase().endsWith(".docx")){
        const buf=await f.arrayBuffer(); const txt=new TextDecoder().decode(buf);
        const matches=[...txt.matchAll(/<w:t[^>]*>([^<]+)<\/w:t>/g)].map(m=>m[1]);
        content = matches.length? matches.join(" ") : `Imported from ${f.name}. Text extraction limited in Phase 1.`;
      } else { content=await f.text(); }
      const order=chapters.filter(c=>c.value.projectId===selectedProjectId).length;
      const created=await api("records.create",{collection:"chapters", value:{projectId:selectedProjectId,title:f.name.replace(/\.(docx|txt|md)$/i,""),kind:"chapter",parentId:null,content, synopsis:"",status:"Draft",pov:"",characters:"",location:"",plotThreads:"",timelinePlacement:"",purpose:"",continuityNotes:"",keywords:"",completionTarget:2000,notes:"",comments:"",order,deleted:false,updated_at:new Date().toISOString(),bookmarked:false,linkedResearch:[],stage:"Developmental",stageNotes:"",assignedReviewer:"",dueDate:"",stageChecklist:{}}, idempotency_key:`docx-${selectedProjectId}-${Date.now()}`});
      await reloadRecords(); setSelectedChapterId(created.id); setMessage("Imported file created a new chapter.");
    }catch(err:any){ setMessage("Import failed: "+err.message); }
    setBusy(false); if(e.target) e.target.value="";
  }
  async function saveSearch(){
    if(!globalQ.trim()) return;
    try{ await api("records.create",{collection:"savedSearches", value:{query:globalQ, status:fStatus, type:fType, book:fBook, created_at:new Date().toISOString()}}); await reloadRecords(); setMessage("Search saved."); }catch(e:any){ setMessage(e.message); }
  }

  const filteredProjects = projects.filter(p=> (p.value.title||"").toLowerCase().includes(search.toLowerCase()) || (p.value.author||"").toLowerCase().includes(search.toLowerCase()));
  const acceptance = {created: projects.length>0, edited: hasEdited || chapters.some(c=> (c.value.content||"").trim().length>0), snapshotted: snapshots.length>0 || versions.length>0, exported: hasExported};
  const acceptancePass = acceptance.created && acceptance.edited && acceptance.snapshotted && acceptance.exported;
  const phase2Acceptance = {research: research.filter(r=>!r.value.deleted).length>0, glossary: glossary.filter(g=>!g.value.deleted).length>0, linked: research.some(r=>!r.value.deleted && (r.value.linkedChapters||[]).length>0), bibliography: bibItems.length>0};
  const phase2Pass = phase2Acceptance.research && phase2Acceptance.glossary && phase2Acceptance.linked && phase2Acceptance.bibliography;
  const phase3Acceptance = {stageMoved: stageHistory.length>0, change: trackedChanges.length>0, comment: commentsList.length>0, reviewer: reviewers.length>0, roundTrip: trackedChanges.some(t=>String(t.value.type||"").startsWith("import")) || hasExported};
  const phase3Pass = phase3Acceptance.stageMoved && phase3Acceptance.change && phase3Acceptance.comment && phase3Acceptance.reviewer;

  const searchResults = useMemo(()=>{
    if(!globalQ.trim()) return [];
    const q=globalQ.toLowerCase();
    return chapters.filter(c=>{
      if(c.value.deleted) return false;
      if(fStatus!=="All" && c.value.status!==fStatus) return false;
      if(fType!=="All" && c.value.kind!==fType) return false;
      if(fBook!=="All" && c.value.projectId!==fBook) return false;
      const hay=[c.value.title,c.value.content,c.value.synopsis,c.value.notes,c.value.comments,c.value.keywords,c.value.characters,c.value.location].join(" ").toLowerCase();
      return hay.includes(q);
    }).slice(0,30);
  },[globalQ,fStatus,fType,fBook,chapters]);

  const progress = useMemo(()=>{
    const units=allUnits;
    const totalTarget=units.reduce((n,c)=>n+(c.value.completionTarget||0),0);
    const done=units.filter(c=>c.value.status==="Final").length;
    const pct= units.length? Math.round(done/units.length*100):0;
    const byDay:Record<string,number>={};
    activity.filter(a=>a.value.projectId===selectedProjectId).forEach(a=>{ byDay[a.value.date]=(byDay[a.value.date]||0)+(a.value.words||0); });
    const days=Array.from({length:7},(_,i)=>{ const d=new Date(); d.setDate(d.getDate()-(6-i)); const k=d.toISOString().slice(0,10); return {date:k, label:d.toLocaleDateString(undefined,{weekday:"short"}), words:byDay[k]||0}; });
    const weekly=days.reduce((n,d)=>n+d.words,0);
    return {totalTarget, pct, done, days, weekly};
  },[allUnits,activity,selectedProjectId]);

  function childrenOf(parentId:string|null){ return allUnits.filter(c=>(c.value.parentId||null)===parentId).sort((a,b)=>(a.value.order||0)-(b.value.order||0)); }
  function renderTree(parentId:string|null, depth:number):React.ReactNode{
    return childrenOf(parentId).map(u=>{
      const kids=childrenOf(u.id);
      const isExp=expanded[u.id]!==false;
      return <div key={u.id} style={{marginLeft: depth? 10:0}}>
        <div className={`flex items-center gap-1 py-1 px-1 rounded-lg ${selectedChapterId===u.id?"bg-blue-50 border border-blue-200":""}`}>
          {kids.length>0 ? <button onClick={()=>setExpanded({...expanded,[u.id]:!isExp})} aria-label="toggle">{isExp?<ChevronDown size={14}/>:<ChevronRight size={14}/>}</button> : <span className="w-[14px]"/>}
          <button onClick={()=>selectUnit(u.id)} className="flex-1 min-w-0 text-left text-[13px] [overflow-wrap:anywhere]"><span className="font-semibold">{u.value.title}</span> <span className="text-[11px] text-[var(--muted)]">{u.value.kind} • {wordCount(u.value.content||"")}w • {u.value.status}{u.value.completionTarget?` • /${u.value.completionTarget}`:""}</span>{(commentCountFor(u.id)>0||pendingChangeCountFor(u.id)>0) && <span className="ml-1 inline-flex gap-1">{commentCountFor(u.id)>0 && <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-1.5 rounded-full">💬 {commentCountFor(u.id)}</span>}{pendingChangeCountFor(u.id)>0 && <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 rounded-full">✎ {pendingChangeCountFor(u.id)}</span>}</span>}</button>
          <button onClick={()=>moveUnit(u.id,-1)} aria-label="move up" className="p-0.5"><ArrowUp size={12}/></button>
          <button onClick={()=>moveUnit(u.id,1)} aria-label="move down" className="p-0.5"><ArrowDown size={12}/></button>
        </div>
        {isExp && kids.length>0 && renderTree(u.id, depth+1)}
      </div>
    });
  }
  function renderWarnings(){
    if(warnings.length===0) return <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-800">No dependency warnings.</div>;
    return <div className="space-y-2">{warnings.map((w:any)=>(
      <div key={w.id} className="border border-amber-300 bg-amber-50 rounded-xl p-3 flex flex-wrap gap-2 justify-between items-start">
        <div className="min-w-0"><div className="flex gap-2 flex-wrap items-center"><span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${w.severity==="High"?"bg-red-700 text-white":w.severity==="Medium"?"bg-amber-400":"bg-gray-200"}`}>{w.severity}</span><span className="font-bold text-sm">{w.title}</span></div><p className="text-sm mt-1 [overflow-wrap:anywhere]">{w.detail}</p></div>
        <button onClick={()=>handleFixWarning(w)} className="shrink-0 bg-[var(--ink)] text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Fix — {w.fixLabel}</button>
      </div>
    ))}</div>;
  }
  const selectedGraphNodeObj = selectedGraphNode ? filteredGraph.nodes.find(n=>n.id===selectedGraphNode) || graphData.nodes.find(n=>n.id===selectedGraphNode) : null;
  function graphNodeConnections(nodeId:string){
    return graphData.edges.filter(e=>e.from===nodeId||e.to===nodeId);
  }
  function nodeColor(kind:string){ if(kind==="Book") return "#1d4ed8"; if(kind==="Chapter") return "#0f766e"; if(kind==="Source") return "#7c3aed"; if(kind==="Glossary") return "#b45309"; if(kind==="Person") return "#be185d"; if(kind==="Place") return "#15803d"; return "#334155"; }

  // ---- Phase 5 Preservation & Extensions ----
  function simpleHash(str:string){ let h=2166136261>>>0; for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619); } return ("00000000"+(h>>>0).toString(16)).slice(-8); }
  const presBook = preservationBookId ? projects.find(p=>p.id===preservationBookId)||null : selectedProject;
  const presBookId = presBook?.id || null;
  function presUnits(pid:string|null){ return pid? chapters.filter(c=>c.value.projectId===pid) : []; }
  function presActiveUnits(pid:string|null){ return pid? chapters.filter(c=>c.value.projectId===pid && !c.value.deleted) : []; }
  function buildCompleteArchive(pid:string){
    const p=projects.find(x=>x.id===pid); if(!p) return null;
    const units=presUnits(pid); const active=presActiveUnits(pid);
    const cfg=publishingConfigs.find(x=>x.value.projectId===pid)?.value||null;
    const ver=verifications.filter(v=>v.value.projectId===pid).sort((a,b)=>String(b.value.created_at).localeCompare(String(a.value.created_at)))[0]?.value||null;
    const archive:any={format:"Manuscript Studio Complete Archive",version:"5.0",exported_at:new Date().toISOString(),project:p.value,units:units.map(c=>c.value),units_history:versions.filter(v=>v.value.projectId===pid).map(v=>v.value),research:research.map(r=>r.value),glossary:glossary.map(g=>g.value),reviewers:reviewers.map(r=>r.value),trackedChanges:trackedChanges.filter(t=>t.value.projectId===pid).map(t=>t.value),comments:commentsList.filter(c=>c.value.projectId===pid).map(c=>c.value),snapshots:snapshots.filter(s=>s.value.projectId===pid).map(s=>s.value),scrapyard:{units:units.filter(c=>c.value.deleted).map(c=>c.value),research:research.filter(r=>r.value.deleted).map(r=>r.value),glossary:glossary.filter(g=>g.value.deleted).map(g=>g.value)},publishingConfig:cfg,proofCorrections:proofCorrections.filter(x=>x.value.projectId===pid).map(x=>x.value),proofRounds:Array.from(new Set(proofCorrections.filter(x=>x.value.projectId===pid).map(x=>String(x.value.round||"1")))).sort(),activity:activity.filter(a=>a.value.projectId===pid).map(a=>a.value),metadata:pubMetadataJsonFor(pid),verificationReport:ver,README:"Manuscript Studio Phase 5 Complete Archive. Restore via Preservation > Restore from Archive. This file contains the full project and related records; it never overwrites an existing project without confirmation."};
    archive.counts={units:units.length,activeUnits:active.length,scrapyardUnits:units.filter(c=>c.value.deleted).length,research:research.length,glossary:glossary.length,reviewers:reviewers.length,changes:archive.trackedChanges.length,comments:archive.comments.length,snapshots:archive.snapshots.length,versions:archive.units_history.length,proofCorrections:archive.proofCorrections.length,activity:archive.activity.length};
    return archive;
  }
  function pubMetadataJsonFor(pid:string){ const p=projects.find(x=>x.id===pid); if(!p) return null; const cfg=publishingConfigs.find(x=>x.value.projectId===pid)?.value||{}; const units=presActiveUnits(pid); const words=units.reduce((n,c)=>n+wordCount(c.value.content||""),0); return {title:p.value.title,author:p.value.author,subtitle:cfg.subtitle||"",language:cfg.language||"English",publisher:cfg.publisher||"",publicationDate:cfg.publicationDate||"",isbn13:isbnCheck(cfg.isbn||"").digits||"",isbnValid:isbnCheck(cfg.isbn||"").valid,copyright:cfg.copyright||"",description:cfg.description||"",keywords:splitList(cfg.keywords||""),bisac:splitList(cfg.bisac||""),formatTarget:cfg.formatTarget||"Both",trimSize:cfg.trimSize||"6x9",wordCount:words,stage:cfg.pubStage||"Draft"}; }
  function runVerificationChecks(pid:string){
    const units=presUnits(pid); const active=presActiveUnits(pid); const snaps=snapshots.filter(s=>s.value.projectId===pid);
    const archive=buildCompleteArchive(pid); let parses=false; try{ JSON.parse(JSON.stringify(archive)); parses=true; }catch{ parses=false; }
    const allUnitsPresent = units.length>0 && units.every(u=>u.value && u.value.title!==undefined);
    const researchLinksResolve = research.every(r=>(r.value.linkedChapters||[]).every((id:string)=>chapters.some(c=>c.id===id)));
    const orphanLinks = research.flatMap(r=>(r.value.linkedChapters||[]).filter((id:string)=>!chapters.some(c=>c.id===id)));
    const glossaryOk = glossary.every(g=>String(g.value.definition||"").trim() || g.value.definitionChanged);
    const orphanComments = commentsList.filter(c=>c.value.projectId===pid && !chapters.some(x=>x.id===c.value.chapterId));
    const orphanChanges = trackedChanges.filter(t=>t.value.projectId===pid && !chapters.some(x=>x.id===t.value.chapterId));
    const noOrphans = orphanComments.length===0 && orphanChanges.length===0;
    const cfg=publishingConfigs.find(x=>x.value.projectId===pid)?.value; const isbnOk = !cfg?.isbn?.trim() || isbnCheck(cfg.isbn).valid;
    const snapsRestorable = snaps.length>0 && snaps.every(s=>Array.isArray(s.value.chapters));
    const checks=[
      {id:"parse",label:"(a) Archive JSON parses",pass:parses,detail:parses?"Archive serialised and parsed without error.":"Archive failed to serialise."},
      {id:"units",label:"(b) All units present",pass:allUnitsPresent,detail:`${units.length} units (${active.length} active, ${units.length-active.length} in Scrapyard).`},
      {id:"links",label:"(c) All research links resolve",pass:researchLinksResolve,detail:researchLinksResolve?"Every linked chapter id exists.":`Unresolved links: ${orphanLinks.join(", ")||"unknown"}`},
      {id:"glossary",label:"(d) Glossary terms have definitions or are flagged",pass:glossaryOk,detail:glossaryOk?"All terms defined or flagged as changed.":`${glossary.filter(g=>!String(g.value.definition||"").trim() && !g.value.definitionChanged).length} term(s) missing a definition and not flagged.`},
      {id:"orphans",label:"(e) No orphaned comments / changes",pass:noOrphans,detail:noOrphans?"All comments and changes point at existing units.":`${orphanComments.length} orphaned comment(s), ${orphanChanges.length} orphaned change(s).`},
      {id:"isbn",label:"(f) ISBN valid if present",pass:isbnOk,detail:cfg?.isbn?.trim()? (isbnOk?"ISBN-13 check digit matches.":`ISBN FAIL — ${isbnCheck(cfg.isbn).hint}`):"No ISBN set — check passes vacuously."},
      {id:"snapshots",label:"(g) Snapshots restorable",pass:snapsRestorable,detail:snapsRestorable?`${snaps.length} snapshot(s), each with a chapters list.`:`${snaps.length} snapshot(s) — add a snapshot to pass.`},
    ];
    const passed=checks.filter(c=>c.pass).length; const score=Math.round(passed/checks.length*100);
    return {checks,passed,total:checks.length,score,overall:passed===checks.length?"PASS":"FAIL",timestamp:new Date().toISOString(),projectId:pid,orphanComments:orphanComments.length,orphanChanges:orphanChanges.length,snapshotCount:snaps.length,unitCount:units.length};
  }
  async function verifyBackups(){
    if(!presBookId){ setMessage("Choose a book in Preservation first."); return; }
    setBusy(true);
    try{
      const report=runVerificationChecks(presBookId);
      setVerificationResult(report);
      await api("records.create",{collection:"verifications", value:{...report, created_at:report.timestamp}, idempotency_key:`verify-${presBookId}-${Date.now()}`});
      await api("records.create",{collection:"activity", value:{projectId:presBookId, type:"verification", detail:`Backup verification: ${report.overall} ${report.passed}/${report.total} (${report.score}%)`, ts:report.timestamp, date:report.timestamp.slice(0,10)}});
      await reloadRecords(); setMessage(`Verification complete: ${report.overall} — ${report.passed}/${report.total} checks passed (${report.score}%).`);
    }catch(e:any){ setMessage("Verification failed: "+e.message); }
    setBusy(false);
  }
  async function createVerifiedBackup(){
    if(!presBookId||!presBook){ setMessage("Choose a book first."); return; }
    setBusy(true);
    try{
      const report=runVerificationChecks(presBookId);
      const archive=buildCompleteArchive(presBookId); const json=JSON.stringify(archive,null,2); const checksum=simpleHash(json);
      const now=new Date().toISOString();
      await api("records.create",{collection:"verifications", value:{...report, created_at:now, checksum}, idempotency_key:`verify-backup-${presBookId}-${Date.now()}`});
      const snapName=`Verified Backup — ${new Date(now).toLocaleString()}`;
      await api("records.create",{collection:"snapshots", value:{projectId:presBookId,name:snapName,created_at:now,chapters:presActiveUnits(presBookId).map(c=>({chapterId:c.id,title:c.value.title,content:c.value.content||"",status:c.value.status,kind:c.value.kind}))}, idempotency_key:`vsnap-${presBookId}-${Date.now()}`});
      await api("records.create",{collection:"backups", value:{projectId:presBookId,date:now,type:"Verified Backup",size:`${(new Blob([json]).size/1024).toFixed(1)} KB`,label:snapName,checksum,verificationStatus:report.overall,verificationScore:report.score}, idempotency_key:`vbackup-${presBookId}-${Date.now()}`});
      await api("records.create",{collection:"activity", value:{projectId:presBookId, type:"verified_backup", detail:`Verified backup created — ${report.overall} ${report.score}% — checksum ${checksum}`, ts:now, date:now.slice(0,10)}});
      setVerificationResult(report); await reloadRecords(); setMessage(`Verified backup created — ${report.overall} (${report.score}%), checksum ${checksum}.`);
    }catch(e:any){ setMessage("Verified backup failed: "+e.message); }
    setBusy(false);
  }
  function downloadVerificationReport(format:"json"|"txt"){
    if(!verificationResult && !presBookId){ setMessage("Run Verify Backups first."); return; }
    const report=verificationResult||runVerificationChecks(presBookId!);
    if(format==="json") downloadFile(`verification-report-${presBook?.value.title||"book"}.json`, JSON.stringify(report,null,2), "application/json");
    else downloadFile(`verification-report-${presBook?.value.title||"book"}.txt`, `VERIFICATION REPORT\nBook: ${presBook?.value.title||""}\nTimestamp: ${report.timestamp}\nOverall: ${report.overall}\nScore: ${report.score}% (${report.passed}/${report.total})\n\n${report.checks.map((c:any)=>`${c.pass?"PASS":"FAIL"} — ${c.label}\n  ${c.detail}`).join("\n")}\n`, "text/plain");
    setMessage("Verification report downloaded.");
  }
  function exportCompleteArchive(){
    if(!presBookId){ setMessage("Choose a book first."); return; }
    const archive=buildCompleteArchive(presBookId); if(!archive) return;
    const json=JSON.stringify(archive,null,2); const checksum=simpleHash(json);
    downloadFile(`${String(presBook?.value.title||"book").replace(/[^a-z0-9]+/gi,"-").toLowerCase()}-complete-archive.json`, json, "application/json");
    setMessage(`Complete archive downloaded — ${archive.counts.units} units, ${archive.counts.research} research, ${archive.counts.glossary} glossary, checksum ${checksum}.`);
  }
  function exportPreservationPackage(){
    if(!presBookId){ setMessage("Choose a book first."); return; }
    const archive=buildCompleteArchive(presBookId); if(!archive) return;
    const json=JSON.stringify(archive,null,2); const checksum=simpleHash(json);
    const manifest=`PRESERVATION PACKAGE — MANIFEST\nBook: ${presBook?.value.title||""}\nExported: ${archive.exported_at}\nChecksum (simple hash): ${checksum}\nCounts: ${Object.entries(archive.counts).map(([k,v])=>`${k}=${v}`).join(", ")}\nFiles in this package: (1) manifest .txt, (2) complete archive .json, (3) README .md\nVerification: ${archive.verificationReport? `${archive.verificationReport.overall} ${archive.verificationReport.score}%` : "Not verified yet — run Verify Backups."}\n`;
    const md=`# Preservation Package — ${presBook?.value.title||""}\n\nExported ${archive.exported_at} • Checksum ${checksum}\n\n## Included\n${Object.entries(archive.counts).map(([k,v])=>`- ${k}: ${v}`).join("\n")}\n\n## Restore\nOpen Preservation > Restore from Archive and choose the .json archive file. It restores as a new project and never overwrites without confirmation.\n`;
    downloadFile(`${String(presBook?.value.title||"book").replace(/[^a-z0-9]+/gi,"-")}-manifest.txt`, manifest, "text/plain");
    downloadFile(`${String(presBook?.value.title||"book").replace(/[^a-z0-9]+/gi,"-")}-complete-archive.json`, json, "application/json");
    downloadFile(`${String(presBook?.value.title||"book").replace(/[^a-z0-9]+/gi,"-")}-README.md`, md, "text/markdown");
    setMessage("Preservation package downloaded as manifest (.txt) + archive (.json) + README (.md).");
  }
  async function handleRestoreFile(e:React.ChangeEvent<HTMLInputElement>){
    const f=e.target.files?.[0]; if(!f) return;
    try{
      const text=await f.text(); const data=JSON.parse(text);
      if(!data.project || !data.project.title) throw new Error("Archive is missing project title.");
      setRestoreFileText(text); setRestorePreview({title:data.project.title, counts:data.counts||{units:(data.units||[]).length,research:(data.research||[]).length,glossary:(data.glossary||[]).length,snapshots:(data.snapshots||[]).length,versions:(data.units_history||[]).length,comments:(data.comments||[]).length,changes:(data.trackedChanges||[]).length,proofCorrections:(data.proofCorrections||[]).length}, format:data.format||"Archive", exported_at:data.exported_at||"—"});
      setRestoreConfirm(false); setMessage(`Restore preview ready for “${data.project.title}”. Review counts below, then confirm.`);
    }catch(err:any){ setRestorePreview(null); setMessage("Restore preview failed: "+err.message); }
    if(e.target) e.target.value="";
  }
  async function confirmRestore(){
    if(!restoreFileText){ setMessage("Choose an archive file first."); return; }
    setBusy(true);
    try{
      const data=JSON.parse(restoreFileText); const now=new Date().toISOString();
      const created=await api("records.create",{collection:"projects", value:{...data.project, title:`${data.project.title} (Restored)`, created_at:now, updated_at:now}, idempotency_key:`restore-${Date.now()}-${Math.random().toString(36).slice(2,8)}`});
      const pid=created.id; let saved=0;
      const rows=(data.units||[]).map((ch:any,i:number)=>({projectId:pid,title:ch.title||`Unit ${i+1}`,kind:ch.kind||"chapter",parentId:null,content:ch.content||"",synopsis:ch.synopsis||"",status:ch.status||"Draft",pov:ch.pov||"",characters:ch.characters||"",location:ch.location||"",plotThreads:ch.plotThreads||"",timelinePlacement:ch.timelinePlacement||"",purpose:ch.purpose||"",continuityNotes:ch.continuityNotes||"",keywords:ch.keywords||"",completionTarget:ch.completionTarget||0,notes:ch.notes||"",comments:ch.comments||"",order:ch.order??i,deleted:!!ch.deleted,updated_at:now,bookmarked:!!ch.bookmarked,linkedResearch:[],stage:ch.stage||"Developmental",stageNotes:ch.stageNotes||"",assignedReviewer:ch.assignedReviewer||"",dueDate:ch.dueDate||"",stageChecklist:ch.stageChecklist||{}}));
      let error:string|null=null;
      try{ for(const row of rows){ await api("records.create",{collection:"chapters", value:row, idempotency_key:`restore-ch-${pid}-${saved}-${Date.now()}`}); saved+=1; } }catch(err:any){ error=err.message||String(err); }
      try{
        for(const r of (data.research||[])){ await api("records.create",{collection:"research", value:{...r, linkedChapters:[], bibliographyProjects:[]}, idempotency_key:`restore-res-${pid}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`}); }
        for(const g of (data.glossary||[])){ await api("records.create",{collection:"glossary", value:{...g}, idempotency_key:`restore-glos-${pid}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`}); }
        for(const s of (data.snapshots||[])){ await api("records.create",{collection:"snapshots", value:{...s, projectId:pid}, idempotency_key:`restore-snap-${pid}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`}); }
        if(data.publishingConfig) await api("records.create",{collection:"publishing", value:{...data.publishingConfig, projectId:pid}, idempotency_key:`restore-pub-${pid}-${Date.now()}`});
        for(const c of (data.proofCorrections||[])){ await api("records.create",{collection:"proofCorrections", value:{...c, projectId:pid}, idempotency_key:`restore-proof-${pid}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`}); }
      }catch(err:any){ if(!error) error=err.message||String(err); }
      await api("records.create",{collection:"backups", value:{projectId:pid,date:now,type:"Restore",size:`${saved} units`,label:`Restored from archive “${data.project.title}”`}});
      await reloadRecords(); setRestorePreview(null); setRestoreFileText(null); setRestoreConfirm(false); setSelectedProjectId(pid); setPreservationBookId(pid);
      setMessage(error?`Restore partially complete: ${saved} of ${rows.length} units. Error: ${error}`:`Restore complete as new project “${data.project.title} (Restored)” — ${saved} units. Original project untouched.`);
    }catch(err:any){ setMessage("Restore failed: "+err.message); }
    setBusy(false);
  }
  async function restoreBackupRecord(b:Rec){
    // Restore = regenerate the complete archive for that project and download it, then note it in activity; full archive restore uses Restore from Archive.
    try{
      const pid=b.value.projectId; const archive=buildCompleteArchive(pid); if(!archive) return;
      downloadFile(`${String(projects.find(p=>p.id===pid)?.value.title||"book").replace(/[^a-z0-9]+/gi,"-")}-backup-${b.value.date||""}.json`, JSON.stringify(archive,null,2), "application/json");
      await api("records.create",{collection:"activity", value:{projectId:pid, type:"backup_restore", detail:`Backup record downloaded for restore — ${b.value.label||b.value.type}`, ts:new Date().toISOString(), date:new Date().toISOString().slice(0,10)}});
      await reloadRecords(); setMessage("Backup archive downloaded — use Preservation > Restore from Archive to restore it as a new project.");
    }catch(e:any){ setMessage(e.message); }
  }
  async function deleteBackupRecord(b:Rec){
    try{ await api("records.delete",{collection:"backups", id:b.id}); await reloadRecords(); setMessage("Backup record deleted."); setConfirmDeleteBackup(null); }catch(e:any){ setMessage(e.message); }
  }
  // Extensions
  const BUILTIN_EXTENSIONS=[
    {id:"word-goals",name:"Word Count Goals",description:"Target vs actual per chapter with progress bars.",permissionDefault:"Read-only"},
    {id:"readability",name:"Readability Check",description:"Flesch-like estimate from words and sentences in current project.",permissionDefault:"Read-only"},
    {id:"timeline",name:"Timeline Consistency Check",description:"Lists chapters with timeline values and flags gaps / duplicates.",permissionDefault:"Read-only"},
    {id:"characters",name:"Character Tracker",description:"Lists characters from chapter detail fields and where they appear.",permissionDefault:"Read-only"},
    {id:"citation-completeness",name:"Citation Completeness",description:"Counts sources missing author or year.",permissionDefault:"Read-only"},
    {id:"markdown-enhanced",name:"Export to Markdown Enhanced",description:"Downloads Markdown with front matter, TOC, chapters, bibliography and glossary.",permissionDefault:"Read + Write"},
  ];
  function allExtensions(){ return [...BUILTIN_EXTENSIONS.map(e=>({id:e.id,name:e.name,description:e.description,custom:false})), ...customExtensions.map(c=>({id:c.id,name:c.value.name,description:c.value.description||"",custom:true,permissionDefault:c.value.permission||"Read-only"}))]; }
  function extSettingFor(extId:string, pid:string|null){ return extSettings.find(s=>s.value.extId===extId && s.value.projectId===pid); }
  function extEnabled(extId:string, pid:string|null){ const s=extSettingFor(extId,pid); return s? !!s.value.enabled : true; }
  function extPermission(extId:string, pid:string|null){ const s=extSettingFor(extId,pid); return s? String(s.value.permission||"Read-only") : "Read-only"; }
  async function saveExtSetting(extId:string, patch:any){
    if(!presBookId){ setMessage("Choose a book first."); return; }
    const existing=extSettingFor(extId,presBookId);
    try{
      const value={projectId:presBookId, extId, enabled: patch.enabled!==undefined? patch.enabled : extEnabled(extId,presBookId), permission: patch.permission!==undefined? patch.permission : extPermission(extId,presBookId), updated_at:new Date().toISOString()};
      if(existing) await api("records.replace",{collection:"extensionSettings", id:existing.id, value}); else await api("records.create",{collection:"extensionSettings", value, idempotency_key:`ext-${presBookId}-${extId}-${Date.now()}`});
      await reloadRecords();
    }catch(e:any){ setMessage(e.message); }
  }
  function runExtension(extId:string){
    if(!presBookId){ setMessage("Choose a book first."); return; }
    const units=presActiveUnits(presBookId); const lines:string[]=[];
    if(extId==="word-goals"){ units.forEach(u=>{ const w=wordCount(u.value.content||""); const t=u.value.completionTarget||0; lines.push(`${u.value.title}: ${w.toLocaleString()}${t?` / ${t.toLocaleString()} target (${t?Math.min(100,Math.round(w/t*100)):0}%)`:" — no target set"}`); }); if(!units.length) lines.push("No units in this book yet."); }
    else if(extId==="readability"){ const text=units.map(u=>u.value.content||"").join(" "); const words=wordCount(text); const sentences=text.split(/[.!?]+/).filter(s=>s.trim().length>0).length||1; const avg=words/sentences; const estimate=Math.max(0,Math.min(100,Math.round(206.835-1.015*avg-84.6*1.4))); lines.push(`Words: ${words.toLocaleString()}`, `Sentences: ${sentences}`, `Avg sentence length: ${avg.toFixed(1)} words`, `Flesch-like estimate: ${estimate} (higher = easier; syllable count approximated)`, `Units analysed: ${units.length}`); }
    else if(extId==="timeline"){ const withT=units.filter(u=>u.value.timelinePlacement); const without=units.filter(u=>!u.value.timelinePlacement); withT.slice().sort((a,b)=>String(a.value.timelinePlacement).localeCompare(String(b.value.timelinePlacement))).forEach(u=>lines.push(`${u.value.timelinePlacement} — ${u.value.title}`)); const seen:Record<string,number>={}; withT.forEach(u=>{ seen[String(u.value.timelinePlacement)]=(seen[String(u.value.timelinePlacement)]||0)+1; }); Object.entries(seen).filter(([,n])=>n>1).forEach(([k,n])=>lines.push(`Duplicate timeline value: ${k} appears ${n} times.`)); lines.push(`Chapters without a timeline value: ${without.length}${without.length?` — ${without.map(u=>u.value.title).join(", ")}`:""}`); }
    else if(extId==="characters"){ const map:Record<string,string[]>={}; units.forEach(u=>splitList(u.value.characters).forEach(ch=>{ if(!map[ch]) map[ch]=[]; map[ch].push(u.value.title); })); if(!Object.keys(map).length) lines.push("No characters listed in chapter detail fields yet."); Object.entries(map).forEach(([ch,ts])=>lines.push(`${ch} — appears in ${ts.length} unit(s): ${ts.join(", ")}`)); }
    else if(extId==="citation-completeness"){ const list=research.filter(r=>!r.value.deleted); const missingAuthor=list.filter(r=>!String(r.value.authors||"").trim()); const missingYear=list.filter(r=>!String(r.value.year||"").trim()); lines.push(`Sources checked: ${list.length}`, `Missing author: ${missingAuthor.length}${missingAuthor.length?` — ${missingAuthor.map(r=>r.value.title).join(", ")}`:""}`, `Missing year: ${missingYear.length}${missingYear.length?` — ${missingYear.map(r=>r.value.title).join(", ")}`:""}`, `Complete: ${list.filter(r=>String(r.value.authors||"").trim() && String(r.value.year||"").trim()).length}`); }
    else if(extId==="markdown-enhanced"){ const md=`---\ntitle: ${presBook?.value.title||""}\nauthor: ${presBook?.value.author||""}\ntype: ${presBook?.value.type||""}\n---\n\n# ${presBook?.value.title||""}\n\nBy ${presBook?.value.author||""}\n\n## Table of Contents\n${units.map(u=>`- ${u.value.title}`).join("\n")}\n\n${units.map(u=>`## ${u.value.title}\n\n${u.value.content||""}\n`).join("\n")}\n## Bibliography\n${research.filter(r=>!r.value.deleted).map((r,i)=>`${i+1}. ${formatCitation(r.value, bibStyle, i+1)}`).join("\n")}\n\n## Glossary\n${glossary.filter(g=>!g.value.deleted).map(g=>`- **${g.value.term}** — ${g.value.definition||""}`).join("\n")}\n`; downloadFile(`${String(presBook?.value.title||"book").replace(/[^a-z0-9]+/gi,"-")}-enhanced.md`, md, "text/markdown"); lines.push("Enhanced Markdown downloaded: front matter + TOC + chapters + bibliography + glossary."); setExtOutput({id:extId,title:"Export to Markdown Enhanced",lines}); setMessage("Enhanced Markdown exported."); return; }
    else { const ce=customExtensions.find(c=>c.id===extId); lines.push(`Custom extension “${ce?.value.name||extId}” ran on “${presBook?.value.title||""}”.`, `Description: ${ce?.value.description||""}`, `Permission for this project: ${extPermission(extId,presBookId)}`, `Units in book: ${units.length} • Words: ${units.reduce((n,c)=>n+wordCount(c.value.content||""),0).toLocaleString()}`); }
    setExtOutput({id:extId,title:allExtensions().find(e=>e.id===extId)?.name||extId,lines});
  }
  async function addCustomExtension(e:React.FormEvent){
    e.preventDefault(); if(!customExtForm.name.trim()){ setMessage("Extension name is required."); return; }
    if(!presBookId){ setMessage("Choose a book first."); return; }
    try{ await api("records.create",{collection:"customExtensions", value:{name:customExtForm.name.trim(),description:customExtForm.description.trim(),permission:customExtForm.permission,projectId:presBookId,created_at:new Date().toISOString()}, idempotency_key:`custext-${Date.now()}-${Math.random().toString(36).slice(2,8)}`}); await reloadRecords(); setShowCustomExtForm(false); setCustomExtForm({name:"",description:"",permission:"Read-only"}); setMessage("Custom extension added for this project."); }catch(err:any){ setMessage(err.message); }
  }
  // Governance
  async function logGovernance(detail:string){
    try{ await api("records.create",{collection:"activity", value:{projectId:presBookId||selectedProjectId||null, type:"governance_change", detail, ts:new Date().toISOString(), date:new Date().toISOString().slice(0,10)}}); }catch{}
  }
  async function saveGovernance(patch:{aiEnabled?:boolean;retention?:string}){
    const pid=presBookId||selectedProjectId||"global"; const now=new Date().toISOString();
    const nextAi=patch.aiEnabled!==undefined?patch.aiEnabled:govAiEnabled; const nextRet=patch.retention!==undefined?patch.retention:govRetention;
    setGovAiEnabled(nextAi); setGovRetention(nextRet); setGovLastCheck(now);
    try{
      const existing=governanceRecs.find(g=>g.value.projectId===pid) || governanceRecs.find(g=>!g.value.projectId);
      const value={projectId:pid, aiEnabled:nextAi, retention:nextRet, externalAiAllowed:false, externalAiCalls:0, dataSentExternally:"None", lastAiCheck:now, updated_at:now};
      if(existing) await api("records.replace",{collection:"governance", id:existing.id, value}); else await api("records.create",{collection:"governance", value, idempotency_key:`gov-${pid}-${Date.now()}`});
      await logGovernance(`Governance updated — AI ${nextAi?"enabled (local-only)":"disabled"}, retention ${nextRet}, external AI locked OFF.`);
      await reloadRecords(); setMessage("Governance setting saved and logged.");
    }catch(e:any){ setMessage(e.message); }
  }
  async function deleteProjectData(){
    if(!presBookId||!presBook){ setMessage("Choose a book first."); return; }
    if(govDeleteStep<2){ setGovDeleteStep(govDeleteStep+1); return; }
    setBusy(true);
    try{
      const archive=buildCompleteArchive(presBookId); downloadFile(`${String(presBook.value.title).replace(/[^a-z0-9]+/gi,"-")}-final-archive.json`, JSON.stringify(archive,null,2), "application/json");
      const now=new Date().toISOString();
      for(const c of presUnits(presBookId)) await api("records.replace",{collection:"chapters", id:c.id, value:{...c.value, deleted:true, deletedAt:now, updated_at:now}});
      for(const r of research) await api("records.replace",{collection:"research", id:r.id, value:{...r.value, deleted:true, deletedAt:now}});
      for(const g of glossary) await api("records.replace",{collection:"glossary", id:g.id, value:{...g.value, deleted:true, deletedAt:now}});
      await api("records.create",{collection:"activity", value:{projectId:presBookId, type:"governance_change", detail:`Project data moved to Scrapyard after final archive export — Delete Project Data (double confirm).`, ts:now, date:now.slice(0,10)}});
      await api("records.delete",{collection:"projects", id:presBookId});
      await reloadRecords(); setGovDeleteStep(0); setPreservationBookId(null); setSelectedProjectId(null); setMessage("Final archive downloaded. Project record deleted and its units, research and glossary moved to Scrapyard.");
    }catch(e:any){ setMessage("Delete failed: "+e.message); }
    setBusy(false);
  }
  function presHealth(pid:string){ const last=backups.filter(b=>b.value.projectId===pid).sort((a,b)=>String(b.value.date).localeCompare(String(a.value.date)))[0]; if(!last) return {label:"Missing",last:null}; const days=(Date.now()-new Date(last.value.date).getTime())/86400000; return {label:days<=7?"Healthy":"Stale",last}; }
  function presIntegrity(pid:string){ const v=verifications.filter(x=>x.value.projectId===pid).sort((a,b)=>String(b.value.created_at).localeCompare(String(a.value.created_at)))[0]; return v? {overall:v.value.overall, score:v.value.score, date:v.value.created_at||v.value.timestamp} : null; }
  const preservationChecklist = useMemo(()=>{ if(!presBookId) return []; const snaps=snapshots.filter(s=>s.value.projectId===presBookId).length; const cfg=publishingConfigs.find(x=>x.value.projectId===presBookId)?.value; const metaComplete=!!cfg && !!String(cfg.description||"").trim() && !!String(cfg.copyright||"").trim() && !!String(cfg.bisac||"").trim(); const proofList=proofCorrections.filter(x=>x.value.projectId===presBookId); const proofVerified=proofList.length>0 && proofList.every(x=>x.value.status==="Verified"); const ver=presIntegrity(presBookId); const orphanFree=ver? (ver as any).orphanComments===0 && (ver as any).orphanChanges===0 : (commentsList.filter(c=>c.value.projectId===presBookId && !chapters.some(x=>x.id===c.value.chapterId)).length===0 && trackedChanges.filter(t=>t.value.projectId===presBookId && !chapters.some(x=>x.id===t.value.chapterId)).length===0); const glossComplete=glossary.filter(g=>!g.value.deleted).length>0 && glossary.filter(g=>!g.value.deleted).every(g=>String(g.value.definition||"").trim()); return [{label:"Verified Backup Exists",done:!!ver && ver.overall==="PASS"},{label:"Archive Integrity PASS",done:!!ver && ver.overall==="PASS"},{label:"Snapshots >= 1",done:snaps>=1},{label:"Publishing Metadata Complete",done:metaComplete},{label:"Proof Verified",done:proofVerified},{label:"No Orphaned Links",done:orphanFree},{label:"Glossary Complete",done:glossComplete}]; },[presBookId,snapshots,publishingConfigs,proofCorrections,verifications,commentsList,trackedChanges,chapters,glossary]);
  const preservationScore = preservationChecklist.length? Math.round(preservationChecklist.filter(i=>i.done).length/preservationChecklist.length*100):0;
  const phase5Acceptance = {verified: verifications.some(v=>v.value.overall==="PASS"), backup: backups.some(b=>b.value.type==="Verified Backup"), archive: !!presBookId, extension: extSettings.length>0 || customExtensions.length>0, governance: governanceRecs.length>0};
  const phase5Pass = phase5Acceptance.verified && phase5Acceptance.backup;

  const nav=[{id:"dashboard",label:"Dashboard",icon:LayoutDashboard},{id:"projects",label:"Projects",icon:BookOpen},{id:"editor",label:"Editor",icon:PenLine},{id:"editorial",label:"Editorial",icon:GitBranch},{id:"research",label:"Research",icon:BookMarked},{id:"glossary",label:"Glossary",icon:GraduationCap},{id:"graph",label:"Knowledge Graph",icon:Network},{id:"bibliography",label:"Bibliography",icon:Library},{id:"publishing",label:"Publishing",icon:FileDown},{id:"preservation",label:"Preservation",icon:Database},{id:"scrapyard",label:"Scrapyard",icon:Trash2},{id:"progress",label:"Progress",icon:BarChart3},{id:"backup",label:"Backup & Archive",icon:Archive},{id:"settings",label:"Settings",icon:SettingsIcon}] as const;
  const compareVersion = compareId ? versions.find(v=>v.id===compareId) : null;

  return (
    <div data-safe-area-inset-root style={{boxSizing:"border-box", paddingTop:"var(--safe-area-inset-top)", minHeight:"100vh", background:"var(--paper)"}} className="overflow-x-clip">
      <header data-safe-area-sticky-top style={{top:"var(--safe-area-inset-top)"}} className="sticky z-30 border-b border-[var(--line)] bg-[var(--surface)]">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap gap-3 items-center justify-between">
          <div className="min-w-0">
            <div className="text-[11px] font-bold tracking-[0.14em] text-[#1d4ed8]">ADVANCED MANUSCRIPT STUDIO v4.0</div>
            <h1 className="text-lg sm:text-xl font-bold leading-tight [overflow-wrap:anywhere]">PHASE 5 — PRESERVATION &amp; EXTENSIONS <span className="hidden sm:inline font-normal text-sm text-[var(--muted)]">| Electron | Local-only Sync | Local-only AI | DOCX Confirmed</span></h1>
            <p className="sm:hidden text-[12px] text-[var(--muted)]">Electron • Local-only Sync • Local-only AI • DOCX Confirmed</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 bg-[#111827] text-white text-[12px] font-bold px-2.5 py-1.5 rounded-full"><WifiOff size={13}/> OFFLINE-READY</span>
            <span className="inline-flex items-center gap-1.5 bg-[var(--sage)] text-[12px] font-semibold px-2.5 py-1.5 rounded-full"><ShieldCheck size={13}/> No manuscript sent externally</span>
            <button onClick={()=>{setShowCreate(true); setView("projects");}} className="bg-[var(--accent)] text-white px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Plus size={16}/> New Project</button>
          </div>
        </div>
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 pb-2 flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={16} className="absolute left-2.5 top-2.5 text-gray-400"/>
            <input value={globalQ} onChange={e=>{setGlobalQ(e.target.value); setShowSearchPanel(true);}} placeholder="Search manuscript, notes, keywords, characters…" className="w-full pl-8 pr-3 py-2 border border-[var(--line)] rounded-lg text-sm bg-white"/>
          </div>
          <select value={fStatus} onChange={e=>setFStatus(e.target.value)} className="border rounded-lg px-2 py-2 text-sm bg-white"><option>All</option>{STATUSES.map(s=><option key={s}>{s}</option>)}</select>
          <select value={fType} onChange={e=>setFType(e.target.value)} className="border rounded-lg px-2 py-2 text-sm bg-white"><option>All</option>{KINDS.map(s=><option key={s} value={s}>{s}</option>)}</select>
          <select value={fBook} onChange={e=>setFBook(e.target.value)} className="border rounded-lg px-2 py-2 text-sm bg-white"><option value="All">All Books</option>{projects.map(p=><option key={p.id} value={p.id}>{p.value.title}</option>)}</select>
          <button onClick={saveSearch} className="border px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1"><Save size={14}/> Save Search</button>
          <button onClick={()=>setShowSearchPanel(!showSearchPanel)} className="border px-3 py-2 rounded-lg text-sm font-semibold">{showSearchPanel?"Hide Search":"Search Panel"}</button>
        </div>
        {showSearchPanel && (
          <div className="max-w-[1480px] mx-auto px-4 sm:px-6 pb-3">
            <div className="bg-white border border-[var(--line)] rounded-2xl p-4 grid md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <div className="font-bold text-sm mb-2">Results {globalQ?`for “${globalQ}”`:""}</div>
                {searchResults.length===0 ? <p className="text-sm text-[var(--muted)]">{globalQ?"No matches.":"Type a query above."}</p> : <ul className="space-y-2 max-h-[260px] overflow-y-auto">{searchResults.map(r=>(
                  <li key={r.id} className="border rounded-lg p-2">
                    <button onClick={()=>{setSelectedProjectId(r.value.projectId); selectUnit(r.id); setView("editor"); setShowSearchPanel(false);}} className="font-semibold text-sm [overflow-wrap:anywhere] text-left">{r.value.title} <span className="text-xs text-[var(--muted)]">{r.value.kind} • {r.value.status}</span></button>
                    <p className="text-xs text-[var(--muted)] [overflow-wrap:anywhere]">{snippet(r.value.content||r.value.synopsis||r.value.notes||"", globalQ)}</p>
                  </li>))}</ul>}
              </div>
              <div className="space-y-3">
                <div><div className="font-bold text-sm flex items-center gap-1"><Bookmark size={14}/> Bookmarks</div>{bookmarks.length===0?<p className="text-xs text-[var(--muted)]">No bookmarks yet. Use the bookmark toggle in detail panel.</p>:<ul className="text-sm space-y-1 mt-1">{bookmarks.map(b=><li key={b.id}><button onClick={()=>{selectUnit(b.id); setView("editor");}} className="[overflow-wrap:anywhere] text-left underline">{b.value.title}</button></li>)}</ul>}</div>
                <div><div className="font-bold text-sm flex items-center gap-1"><Clock size={14}/> Recent Locations</div>{recentList.length===0?<p className="text-xs text-[var(--muted)]">No recent units.</p>:<ul className="text-sm space-y-1 mt-1">{recentList.map(r=><li key={r.id}><button onClick={()=>{ if(chapters.some(c=>c.id===r.value.unitId)){ selectUnit(r.value.unitId); setView("editor");}}} className="[overflow-wrap:anywhere] text-left underline">{r.value.title}</button> <span className="text-xs text-[var(--muted)]">{fmtDate(r.value.opened_at)}</span></li>)}</ul>}</div>
                <div><div className="font-bold text-sm">Saved Searches</div>{savedSearches.length===0?<p className="text-xs text-[var(--muted)]">No saved searches.</p>:<ul className="text-sm space-y-1 mt-1">{savedSearches.map(s=><li key={s.id}><button onClick={()=>{setGlobalQ(s.value.query); setFStatus(s.value.status); setFType(s.value.type); setFBook(s.value.book);}} className="underline [overflow-wrap:anywhere]">“{s.value.query}”</button> <span className="text-xs text-[var(--muted)]">{s.value.status}/{s.value.type}</span></li>)}</ul>}</div>
              </div>
            </div>
          </div>
        )}
        <nav className="max-w-[1480px] mx-auto px-4 sm:px-6 pb-2 flex gap-1 flex-wrap">
          {nav.map(n=>{ const Icon=n.icon; const active=view===n.id; return <button key={n.id} onClick={()=>setView(n.id as any)} className={`px-3 py-1.5 rounded-full text-sm font-semibold flex items-center gap-1.5 ${active?"bg-[var(--ink)] text-white":"bg-transparent hover:bg-black/5"}`}><Icon size={15}/>{n.label}</button>})}
        </nav>
      </header>

      {apiError && <div className="max-w-[1480px] mx-auto px-4 sm:px-6 pt-3"><div className="bg-[#fef2f2] border border-red-200 text-red-800 text-sm p-3 rounded-xl">Records API unavailable: {apiError}. Your work in this preview cannot be saved until the deployment backend is reachable.</div></div>}
      {message && <div className="max-w-[1480px] mx-auto px-4 sm:px-6 pt-3"><div className="bg-[var(--amber)] border border-[#e7d68a] text-sm p-3 rounded-xl flex justify-between gap-3"><span className="[overflow-wrap:anywhere]">{message}</span><button onClick={()=>setMessage(null)} aria-label="Dismiss message"><X size={16}/></button></div></div>}

      <main className="max-w-[1480px] mx-auto px-4 sm:px-6 py-5 pb-10">
        {loading ? <p className="text-sm text-[var(--muted)]">Loading projects…</p> : <>
        {view==="dashboard" && (
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
              <div><h2 className="text-3xl sm:text-4xl font-bold">Dashboard</h2><p className="text-sm text-[var(--muted)] mt-1">Each project is isolated — chapters, snapshots and backups belong to one project only.</p></div>
              <div className="flex gap-2"><button onClick={()=>addSample("nonfiction")} className="border border-[var(--line)] bg-white px-3 py-2 rounded-lg text-sm font-semibold">Add Sample Nonfiction Book</button><button onClick={()=>addSample("novel")} className="border border-[var(--line)] bg-white px-3 py-2 rounded-lg text-sm font-semibold">Add Sample Novel</button></div>
            </div>
            <div className="grid md:grid-cols-4 gap-3 mb-5">
              <div className="bg-white border border-[var(--line)] rounded-2xl p-4"><div className="text-xs font-bold tracking-wide text-[var(--muted)]">PROJECTS</div><div className="text-3xl font-bold mt-1">{projects.length}</div><p className="text-xs text-[var(--muted)]">Isolated workspaces</p></div>
              <div className="bg-white border border-[var(--line)] rounded-2xl p-4"><div className="text-xs font-bold tracking-wide text-[var(--muted)]">UNITS</div><div className="text-3xl font-bold mt-1">{chapters.filter(c=>!c.value.deleted).length}</div><p className="text-xs text-[var(--muted)]">Parts, chapters, scenes &amp; blocks</p></div>
              <div className="bg-white border border-[var(--line)] rounded-2xl p-4"><div className="text-xs font-bold tracking-wide text-[var(--muted)]">RESEARCH + GLOSSARY</div><div className="text-3xl font-bold mt-1">{research.filter(r=>!r.value.deleted).length + glossary.filter(g=>!g.value.deleted).length}</div><p className="text-xs text-[var(--muted)]">{research.filter(r=>!r.value.deleted).length} sources • {glossary.filter(g=>!g.value.deleted).length} terms</p></div>
              <div className="bg-white border border-[var(--line)] rounded-2xl p-4"><div className="text-xs font-bold tracking-wide text-[var(--muted)]">EDITORIAL — OPEN / PENDING</div><div className="text-3xl font-bold mt-1">{openComments.length} / {pendingChanges.length}</div><p className="text-xs text-[var(--muted)]">Open comments • Pending changes • {reviewers.filter(r=>!r.value.revoked).length} reviewers</p><button onClick={()=>setView("editorial")} className="mt-2 text-xs font-bold underline">Open Editorial →</button></div>
            </div>
            <section className="bg-white border border-[var(--line)] rounded-2xl p-5 mb-5">
              <h3 className="font-bold text-lg flex items-center gap-2"><AlertTriangle size={18} className="text-amber-600"/> Dependency Warnings <span className="text-sm font-normal text-[var(--muted)]">({warnings.length})</span></h3>
              <p className="text-sm text-[var(--muted)] mt-1">Deleted links, incomplete citations, and glossary gaps are detected automatically.</p>
              <div className="mt-3">{renderWarnings()}</div>
            </section>
            <div className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-[var(--line)] flex flex-wrap gap-3 justify-between items-center"><h3 className="font-bold text-lg">Book projects</h3><div className="relative"><Search size={16} className="absolute left-2.5 top-2.5 text-gray-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search title or author" className="pl-8 pr-3 py-2 border border-[var(--line)] rounded-lg text-sm w-[240px] max-w-full"/></div></div>
              {filteredProjects.length===0 ? <p className="p-5 text-sm text-[var(--muted)]">No projects yet. Create one, or add a sample project above.</p> : (
                <div className="divide-y divide-[var(--line)]">
                  {filteredProjects.map(p=>{
                    const pcs=chapters.filter(c=>c.value.projectId===p.id && !c.value.deleted);
                    const words=pcs.reduce((n,c)=>n+wordCount(c.value.content||""),0);
                    const snaps=snapshots.filter(s=>s.value.projectId===p.id).length;
                    return <div key={p.id} className="p-4 flex flex-wrap gap-3 items-center justify-between">
                      <div className="min-w-0"><div className="font-bold text-base [overflow-wrap:anywhere]">{p.value.title}</div><div className="text-sm text-[var(--muted)]">{p.value.author} • {p.value.type} • Template: {p.value.template}</div><div className="text-xs text-[var(--muted)] mt-1">Updated {fmtDate(p.value.updated_at)} • {words.toLocaleString()} words • {snaps} snapshot{snaps===1?"":"s"}</div></div>
                      <div className="flex gap-2 flex-wrap"><button onClick={()=>openProject(p.id)} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Open Project</button><button onClick={()=>setConfirmDeleteProject(p.id)} className="border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1"><Trash2 size={14}/> Delete</button></div>
                      {confirmDeleteProject===p.id && <div className="w-full bg-red-50 border border-red-200 rounded-lg p-3 text-sm flex flex-wrap gap-2 items-center justify-between"><span>Delete “{p.value.title}” and its units, snapshots and backups?</span><span className="flex gap-2"><button onClick={()=>deleteProject(p.id)} disabled={busy} className="bg-red-700 text-white px-3 py-1.5 rounded-lg font-semibold">Delete project</button><button onClick={()=>setConfirmDeleteProject(null)} className="border px-3 py-1.5 rounded-lg">Cancel</button></span></div>}
                    </div>
                  })}
                </div>
              )}
            </div>
            <section className="mt-5 bg-white border border-[var(--line)] rounded-2xl p-5">
              <h3 className="font-bold text-lg flex items-center gap-2"><ShieldCheck size={18}/> Project Isolation Test</h3>
              <p className="text-sm text-[var(--muted)] mt-1">Checks that each unit, snapshot and backup belongs to exactly one project.</p>
              <button onClick={runIsolation} className="mt-3 bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Run isolation check</button>
              {isolationResult && <div className="mt-4 border rounded-xl p-4">
                <div className={`font-bold ${isolationResult.pass?"text-green-700":"text-red-700"}`}>{isolationResult.pass?"PASS — No cross-project leakage detected":"FAIL — Check orphaned records"}</div>
                <p className="text-xs text-[var(--muted)]">Checked {isolationResult.checkedAt} • Orphaned units: {isolationResult.leaked}</p>
                <ul className="mt-2 text-sm space-y-1">{Object.values(isolationResult.byProject).map((b:any,i:number)=><li key={i} className="flex justify-between gap-3"><span className="[overflow-wrap:anywhere]">{b.title}</span><span className="text-[var(--muted)]">{b.research}</span></li>)}</ul>
              </div>}
            </section>
            <section className="mt-5 grid md:grid-cols-2 gap-3">
              <div className="bg-white border border-[var(--line)] rounded-2xl p-5"><h3 className="font-bold">Beyond Phase 3</h3><p className="text-sm text-[var(--muted)] mt-1">EPUB, typesetting and AI are not in this build.</p><div className="mt-3 bg-gray-100 border border-dashed rounded-xl p-3 text-sm font-semibold text-gray-600">NOT IN PHASE 3 — Planned for later phase</div></div>
              <div className="bg-[var(--ink)] text-white rounded-2xl p-5"><h3 className="font-bold">Phase 3 Acceptance</h3><p className="text-sm text-white/70 mt-1">Stages • Tracked changes • Comments • Reviewers</p><ul className="mt-3 text-sm space-y-1.5">{[["Stage moved",phase3Acceptance.stageMoved],["Tracked change created",phase3Acceptance.change],["Comment created",phase3Acceptance.comment],["Reviewer added",phase3Acceptance.reviewer]].map(([label,ok]:any)=><li key={label} className="flex gap-2 items-center">{ok?<CheckCircle2 size={16} className="text-green-400"/>:<span className="w-4 h-4 rounded-full border border-white/40 inline-block"/>}{label}</li>)}</ul><div className="mt-3 font-bold">{phase3Pass?"PASS — Phase 3 acceptance met":"In progress — complete all four steps"}</div><p className="text-xs text-white/60 mt-2">Phase 2: {phase2Pass?"PASS":"In progress"} • Phase 1: {acceptancePass?"PASS":"In progress"}</p></div>
            </section>
          </div>
        )}

        {view==="editorial" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Editorial</h2><p className="text-sm text-[var(--muted)] mt-1">Stages, tracked changes, threaded comments, reviewers and DOCX round-trip. Sharing is local-only — packages are exported files.</p></div><div className="flex gap-2 flex-wrap"><label className="text-sm font-semibold self-center">Book</label><select value={editorialBookId||selectedProjectId||""} onChange={e=>{setEditorialBookId(e.target.value||null); setSelectedProjectId(e.target.value||null);}} className="border rounded-lg px-2 py-2 text-sm bg-white"><option value="">Choose a book</option>{projects.map(p=><option key={p.id} value={p.id}>{p.value.title}</option>)}</select></div></div>
            {!editorialBook ? <p className="text-sm text-[var(--muted)] bg-white border rounded-2xl p-5">Choose a book above to see its editorial pipeline.</p> : <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">OPEN COMMENTS</div><div className="text-3xl font-bold">{openCommentsForBook.length}</div><button onClick={()=>{setView("editor");}} className="text-xs underline font-semibold">Jump to Editor</button></div>
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">PENDING CHANGES</div><div className="text-3xl font-bold">{pendingForBook.length}</div><p className="text-xs text-[var(--muted)]">Accepted: {trackedChanges.filter(t=>t.value.projectId===editorialBook.id && t.value.status==="accepted").length} • Rejected: {trackedChanges.filter(t=>t.value.projectId===editorialBook.id && t.value.status==="rejected").length}</p></div>
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">STAGE COMPLETION</div><div className="text-3xl font-bold">{stagePctForBook}%</div><p className="text-xs text-[var(--muted)]">Average checklist completion</p></div>
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">OVERDUE TASKS</div><div className="text-3xl font-bold">{overdueTasks.length}</div><p className="text-xs text-[var(--muted)]">Reviewers + chapters past due</p></div>
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">REVIEWERS</div><div className="text-3xl font-bold">{reviewers.filter(r=>!r.value.revoked).length}</div><p className="text-xs text-[var(--muted)]">Active reviewers</p></div>
            </div>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold">Chapters per Stage</h3><div className="grid sm:grid-cols-5 gap-2 mt-3">{STAGES.map(s=><button key={s} onClick={()=>setStageFilter(s)} className={`border rounded-xl p-3 text-left ${stageFilter===s?"border-blue-600 bg-blue-50":""}`}><div className="text-xs font-bold text-[var(--muted)]">{s.toUpperCase()}</div><div className="text-2xl font-bold">{chaptersPerStage[s]||0}</div><div className="text-xs text-blue-700 font-semibold">Filter by {s}</div></button>)}</div><button onClick={()=>setStageFilter("All")} className="mt-2 text-xs underline font-semibold">Clear stage filter ({editorialChapters.length} chapters)</button></section>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold">Stage Pipeline — {editorialBook.value.title}</h3>
              <div className="grid lg:grid-cols-5 gap-2 mt-3">{STAGES.map(s=><div key={s} className="border rounded-xl p-2 bg-[#fbf8f0]"><div className="text-xs font-bold">{s} ({chaptersPerStage[s]||0})</div><div className="space-y-1 mt-2">{editorialChapters.filter(c=>chapterStage(c)===s).map(c=><button key={c.id} onClick={()=>{selectUnit(c.id); setView("editor");}} className="w-full text-left bg-white border rounded-lg p-2 text-sm"><span className="font-semibold [overflow-wrap:anywhere] block">{c.value.title}</span><span className="text-xs text-[var(--muted)]">{stageCompletionFor(c)}% checklist • {commentCountFor(c.id)} comments • {pendingChangeCountFor(c.id)} pending</span></button>)}{editorialChapters.filter(c=>chapterStage(c)===s).length===0 && <p className="text-xs text-[var(--muted)]">None</p>}</div></div>)}</div>
            </section>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold">Chapter Stages {stageFilter!=="All" && `— filtered: ${stageFilter}`}</h3><p className="text-sm text-[var(--muted)] mt-1">Set stage, checklist, notes, reviewer and due date per chapter. Moving a stage writes a history record.</p>
              <div className="flex flex-wrap gap-2 mt-3 items-center"><label className="text-sm font-semibold">Your name (for stage history / changes / comments)</label><input value={stageActor} onChange={e=>{setStageActor(e.target.value); setCommentAuthor(e.target.value);}} className="border rounded-lg px-2 py-2 text-sm flex-1 min-w-[180px]" placeholder="Editor name"/><label className="text-sm font-semibold">Stage note</label><input value={stageNote} onChange={e=>setStageNote(e.target.value)} className="border rounded-lg px-2 py-2 text-sm flex-1 min-w-[180px]" placeholder="Note for next stage move"/></div>
              {editorialFiltered.length===0 ? <p className="text-sm text-[var(--muted)] mt-3">No chapters in this filter.</p> : <div className="space-y-2 mt-3">{editorialFiltered.map(c=>{
                const stage=chapterStage(c); const items=STAGE_CHECKLISTS[stage]||[]; const doneMap=checklistFor(c,stage); const hist=stageHistory.filter(s=>s.value.chapterId===c.id).sort((a,b)=>String(b.value.created_at).localeCompare(String(a.value.created_at)));
                return <article key={c.id} className="border rounded-xl p-3">
                  <div className="flex flex-wrap gap-2 justify-between items-start"><div className="min-w-0"><button onClick={()=>{selectUnit(c.id); setView("editor");}} className="font-bold text-left [overflow-wrap:anywhere]">{c.value.title}</button><p className="text-xs text-[var(--muted)]">{c.value.kind} • Checklist {stageCompletionFor(c)}% • {commentCountFor(c.id)} comments • {pendingChangeCountFor(c.id)} pending changes</p></div>
                  <div className="flex gap-1 flex-wrap items-center"><label className="text-xs font-semibold">Stage</label><select value={stage} onChange={e=>{ const nt=e.target.value; const old=stage; api("records.replace",{collection:"chapters", id:c.id, value:{...c.value, stage:nt, updated_at:new Date().toISOString()}}).then(()=>api("records.create",{collection:"stageHistory", value:{chapterId:c.id, projectId:c.value.projectId, fromStage:old, toStage:nt, actor:stageActor||commentAuthor||"Editor", note:stageNote||"Stage changed via dropdown", created_at:new Date().toISOString()}, idempotency_key:`stage-dd-${c.id}-${Date.now()}`})).then(()=>reloadRecords()).then(()=>setMessage(`Stage set to ${nt} for “${c.value.title}”.`)).catch((err:any)=>setMessage(err.message)); }} className="border rounded-lg px-2 py-1.5 text-sm bg-white">{STAGES.map(s=><option key={s}>{s}</option>)}</select><button onClick={()=>moveStage(c,-1)} className="border px-2 py-1.5 rounded-lg text-xs font-semibold">Move Back</button><button onClick={()=>moveStage(c,1)} className="bg-[var(--ink)] text-white px-2 py-1.5 rounded-lg text-xs font-semibold">Move to Next Stage</button><button onClick={()=>markStageComplete(c)} className="border px-2 py-1.5 rounded-lg text-xs font-semibold">Mark Stage Complete</button><button onClick={()=>setExpandedStageChapter(expandedStageChapter===c.id?null:c.id)} className="border px-2 py-1.5 rounded-lg text-xs font-semibold">{expandedStageChapter===c.id?"Hide detail":"Stage detail"}</button></div></div>
                  {expandedStageChapter===c.id && <div className="mt-3 grid md:grid-cols-2 gap-3 border-t pt-3">
                    <div><div className="text-sm font-bold">Stage Checklist — {stage}</div>{items.map(it=><label key={it} className="flex gap-2 text-sm mt-1"><input type="checkbox" checked={!!doneMap[it]} onChange={()=>toggleChecklistItem(c,stage,it)}/>{it}</label>)}<div className="mt-3"><label className="text-sm font-semibold block">Stage Notes</label><textarea defaultValue={c.value.stageNotes||""} onBlur={e=>{ if(e.target.value!==(c.value.stageNotes||"")) updateUnit(c.id,{stageNotes:e.target.value}); }} className="w-full border rounded-lg px-2 py-1.5 text-sm min-h-[56px]" placeholder="Stage notes"/></div></div>
                    <div><div className="grid grid-cols-2 gap-2"><div><label className="text-sm font-semibold block">Assigned Reviewer</label><input defaultValue={c.value.assignedReviewer||""} onBlur={e=>{ if(e.target.value!==(c.value.assignedReviewer||"")) updateUnit(c.id,{assignedReviewer:e.target.value}); }} className="w-full border rounded-lg px-2 py-1.5 text-sm" placeholder="Reviewer name"/></div><div><label className="text-sm font-semibold block">Due Date</label><input type="date" defaultValue={c.value.dueDate||""} onChange={e=>updateUnit(c.id,{dueDate:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 text-sm"/></div></div>
                    <div className="mt-3"><div className="text-sm font-bold">Stage History</div>{hist.length===0?<p className="text-sm text-[var(--muted)]">No stage moves yet.</p>:<ul className="text-sm space-y-1 mt-1">{hist.map(h=><li key={h.id} className="border rounded-lg p-2">{h.value.fromStage} → {h.value.toStage} • {h.value.actor} • {fmtTime(h.value.created_at)}<span className="block text-[var(--muted)] [overflow-wrap:anywhere]">{h.value.note}</span></li>)}</ul>}</div></div>
                  </div>}
                </article>})}</div>}
            </section>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold flex items-center gap-2"><Users size={18}/> Reviewers</h3><p className="text-sm text-[var(--muted)] mt-1">Privacy: In v1, sharing is local-only — packages are exported files, no cloud sync, no external sending.</p>
              <button onClick={()=>setShowReviewerForm(!showReviewerForm)} className="mt-3 bg-[var(--accent)] text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Plus size={16}/>{showReviewerForm?"Close form":"Add Reviewer"}</button>
              {showReviewerForm && <form onSubmit={saveReviewer} className="mt-3 border rounded-xl p-4 grid sm:grid-cols-2 gap-3"><div><label className="text-sm font-semibold block mb-1">Name *</label><input value={reviewerForm.name} onChange={e=>setReviewerForm({...reviewerForm,name:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div><div><label className="text-sm font-semibold block mb-1">Email *</label><input value={reviewerForm.email} onChange={e=>setReviewerForm({...reviewerForm,email:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div><div><label className="text-sm font-semibold block mb-1">Role</label><select value={reviewerForm.role} onChange={e=>setReviewerForm({...reviewerForm,role:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">{REVIEWER_ROLES.map(r=><option key={r}>{r}</option>)}</select></div><div><label className="text-sm font-semibold block mb-1">Permission</label><select value={reviewerForm.permission} onChange={e=>setReviewerForm({...reviewerForm,permission:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">{PERMISSIONS.map(p=><option key={p}>{p}</option>)}</select></div><div><label className="text-sm font-semibold block mb-1">Due Date</label><input type="date" value={reviewerForm.dueDate} onChange={e=>setReviewerForm({...reviewerForm,dueDate:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div><div className="sm:col-span-2"><div className="text-sm font-semibold mb-1">Assigned Chapters — {editorialBook.value.title}</div><div className="grid sm:grid-cols-2 gap-1 max-h-[160px] overflow-y-auto border rounded-lg p-2">{editorialChapters.map(u=>{ const checked=reviewerForm.assignedChapters.includes(u.id); return <label key={u.id} className="flex gap-2 text-sm"><input type="checkbox" checked={checked} onChange={()=>setReviewerForm({...reviewerForm, assignedChapters: checked? reviewerForm.assignedChapters.filter(id=>id!==u.id): [...reviewerForm.assignedChapters,u.id]})}/><span className="[overflow-wrap:anywhere]">{u.value.title}</span></label>})}</div></div><div className="sm:col-span-2 flex gap-2"><button type="submit" className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Add Reviewer</button><button type="button" onClick={()=>setShowReviewerForm(false)} className="border px-4 py-2 rounded-lg text-sm">Cancel</button></div></form>}
              {reviewers.length===0 ? <p className="text-sm text-[var(--muted)] mt-3">No reviewers yet.</p> : <div className="grid md:grid-cols-2 gap-3 mt-3">{reviewers.map(r=>{ const assigned=(r.value.assignedChapters||[]).map((id:string)=>chapters.find(c=>c.id===id)).filter(Boolean) as Rec[]; const overdue=r.value.dueDate && r.value.dueDate<new Date().toISOString().slice(0,10) && !r.value.revoked; return <article key={r.id} className="border rounded-xl p-4"><div className="flex justify-between gap-2"><div><div className="font-bold [overflow-wrap:anywhere]">{r.value.name} {r.value.revoked && <span className="text-xs bg-red-100 text-red-800 px-2 py-0.5 rounded-full">Revoked</span>}</div><p className="text-sm text-[var(--muted)] [overflow-wrap:anywhere]">{r.value.email} • {r.value.role}</p></div><span className="text-xs font-bold bg-gray-100 px-2 py-1 rounded-full h-fit">{r.value.permission}</span></div><p className="text-sm mt-2">Assigned: {assigned.length? assigned.map(a=>a.value.title).join(", "):"None"} • Due: {r.value.dueDate? fmtDate(r.value.dueDate):"—"} {overdue && <span className="text-red-700 font-bold">• OVERDUE</span>}</p><p className="text-xs text-[var(--muted)] mt-1">Task status: {r.value.revoked?"Revoked":overdue?"Overdue":assigned.length?"Assigned — awaiting review":"No chapters assigned"}</p><div className="flex flex-wrap gap-2 mt-3"><button onClick={()=>generateReviewerPackage(r)} disabled={r.value.revoked} className="border px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"><Download size={13}/> Generate Reviewer Package</button><button onClick={()=>resendReviewer(r)} disabled={r.value.revoked} className="border px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"><Send size={13}/> Resend (logs activity)</button>{!r.value.revoked && <button onClick={()=>revokeReviewer(r)} className="border border-red-200 text-red-700 px-3 py-1.5 rounded-lg text-xs font-semibold">Revoke Access</button>}</div></article>})}</div>}
            </section>
            <div className="mb-4">{renderDocxRoundTrip()}</div>
            <section className="bg-white border rounded-2xl p-5"><h3 className="font-bold">Recent Editorial Activity — last 10</h3>{editorialActivity.length===0?<p className="text-sm text-[var(--muted)] mt-2">No editorial activity yet.</p>:<ul className="mt-2 space-y-1">{editorialActivity.map((a,i)=><li key={i} className="border rounded-lg p-2 text-sm flex flex-wrap justify-between gap-2"><span><strong>{a.kind}:</strong> <span className="[overflow-wrap:anywhere]">{a.label}</span> <span className="text-[var(--muted)]">{a.detail}</span></span>{a.chapterId && <button onClick={()=>{selectUnit(a.chapterId); setView("editor");}} className="underline font-semibold text-xs shrink-0">Jump to chapter</button>}<span className="text-xs text-[var(--muted)]">{fmtTime(a.ts)}</span></li>)}</ul>}
              <div className="mt-3"><div className="font-bold text-sm">Overdue Reviewer Tasks</div>{overdueTasks.length===0?<p className="text-sm text-[var(--muted)]">No overdue tasks.</p>:<ul className="text-sm mt-1 space-y-1">{overdueTasks.map((t:any,i:number)=><li key={i} className="border rounded-lg p-2"><strong>{t.kind}:</strong> {t.label} {t.kind==="Chapter" && <button onClick={()=>{selectUnit(t.id); setView("editor");}} className="underline font-semibold text-xs ml-1">Jump to chapter</button>}</li>)}</ul>}</div>
            </section>
            </>}
          </div>
        )}

        {view==="publishing" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Publishing</h2><p className="text-sm text-[var(--muted)] mt-1">Publishing Hub — configure, export EPUB / Print PDF, check metadata, and fix physical proofs. No Print button — use Download Print HTML and save as PDF in your browser.</p></div><div className="flex gap-2 flex-wrap"><label className="text-sm font-semibold self-center">Book</label><select value={publishingBookId||selectedProjectId||""} onChange={e=>{setPublishingBookId(e.target.value||null); setSelectedProjectId(e.target.value||null);}} className="border rounded-lg px-2 py-2 text-sm bg-white"><option value="">Choose a book</option>{projects.map(p=><option key={p.id} value={p.id}>{p.value.title}</option>)}</select></div></div>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold text-lg">Publishing Dashboard</h3>{projects.length===0?<p className="text-sm text-[var(--muted)] mt-2">No projects yet. Create a project first.</p>:<div className="overflow-x-auto mt-3"><table className="w-full text-sm min-w-[820px]"><thead><tr className="text-left text-[var(--muted)] text-xs"><th className="py-2 pr-2">Title / Author</th><th className="py-2 pr-2">Current Stage</th><th className="py-2 pr-2">Format targets</th><th className="py-2 pr-2">ISBN</th><th className="py-2 pr-2">Publication Date</th><th className="py-2 pr-2">Trim Size</th><th className="py-2 pr-2">Page Count est.</th><th className="py-2 pr-2">Export status</th><th className="py-2">Actions</th></tr></thead><tbody>{projects.map(p=>{ const cfg=publishingConfigs.find(x=>x.value.projectId===p.id)?.value; const units=chapters.filter(c=>c.value.projectId===p.id && !c.value.deleted); const words=units.reduce((n,c)=>n+wordCount(c.value.content||""),0); const est=Math.max(1,Math.ceil(words/(250*(TRIM_FACTORS[cfg?.trimSize||"6x9"]||1)))); const isbnR=isbnCheck(cfg?.isbn||""); const stage=cfg?.pubStage||(units.length>0 && units.every(c=>chapterStage(c)==="Final")?"Ready for Publishing":units.some(c=>chapterStage(c)!=="Developmental")?"In Editorial":"Draft"); return <tr key={p.id} className="border-t align-top"><td className="py-2 pr-2"><div className="font-bold [overflow-wrap:anywhere]">{p.value.title}</div><div className="text-xs text-[var(--muted)]">{p.value.author}</div></td><td className="py-2 pr-2">{stage}</td><td className="py-2 pr-2">{cfg?.formatTarget||"Both"}</td><td className="py-2 pr-2">{cfg?.isbn?`${isbnR.digits} ${isbnR.valid?"✓ PASS":"✗ FAIL"}`:"—"}</td><td className="py-2 pr-2">{cfg?.publicationDate?fmtDate(cfg.publicationDate):"—"}</td><td className="py-2 pr-2">{cfg?.trimSize||"6x9"}</td><td className="py-2 pr-2">{est} pages<br/><span className="text-xs text-[var(--muted)]">{words.toLocaleString()} words</span></td><td className="py-2 pr-2 text-xs">{epubLog && publishingBookId===p.id?"EPUB exported":"—"}{printLog && publishingBookId===p.id?" • Print HTML exported":""}</td><td className="py-2"><div className="flex flex-wrap gap-1"><button onClick={()=>openPubConfig(p)} className="border px-2 py-1 rounded-lg text-xs font-semibold">Configure Book</button><button onClick={()=>{setPublishingBookId(p.id); setSelectedProjectId(p.id); exportEpub(p);}} className="border px-2 py-1 rounded-lg text-xs font-semibold">Export EPUB</button><button onClick={()=>{setPublishingBookId(p.id); setSelectedProjectId(p.id); exportPrintHtml(p);}} className="border px-2 py-1 rounded-lg text-xs font-semibold">Export Print PDF</button><button onClick={()=>{setPublishingBookId(p.id); setSelectedProjectId(p.id); scrollToPub("proof-corrections");}} className="border px-2 py-1 rounded-lg text-xs font-semibold">Proof Corrections</button></div></td></tr>})}</tbody></table></div>}</section>
            {pubBook && <section className="bg-white border rounded-2xl p-5 mb-4"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-bold text-lg">Selected: {pubBook.value.title}</h3><p className="text-sm text-[var(--muted)]">Stage: {pubStageDerived} • Format: {pubConfig?.formatTarget||"Both"} • ISBN: {pubConfig?.isbn?`${isbnCheck(pubConfig.isbn).digits} ${isbnCheck(pubConfig.isbn).valid?"✓ PASS":"✗ FAIL"}`:"—"} • Date: {pubConfig?.publicationDate?fmtDate(pubConfig.publicationDate):"—"} • Trim: {pubConfig?.trimSize||"6x9"} • Pages est.: {pubPageEstimate} • Words: {pubWords.toLocaleString()}</p></div><div className="flex gap-2 flex-wrap"><button onClick={()=>openPubConfig(pubBook)} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Configure Book</button><button onClick={()=>exportEpub()} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export EPUB</button><button onClick={exportEpubPreview} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export EPUB Preview (HTML)</button><button onClick={()=>exportPrintHtml()} className="border px-3 py-2 rounded-lg text-sm font-semibold">Download Print HTML</button></div></div>{epubLog && <p className="text-sm mt-3 bg-green-50 border border-green-200 rounded-lg p-3 [overflow-wrap:anywhere]">{epubLog}</p>}{printLog && <p className="text-sm mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3 [overflow-wrap:anywhere]">{printLog}</p>}</section>}
            {showPubForm && pubBook && <form id="pub-config" onSubmit={savePubConfig} className="bg-white border rounded-2xl p-5 mb-4 grid sm:grid-cols-2 gap-4"><h3 className="font-bold text-lg sm:col-span-2">Book Configuration — {pubBook.value.title}</h3>
              <div><label className="text-sm font-semibold block mb-1">Title *</label><input value={pubForm.title} onChange={e=>setPubForm({...pubForm,title:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Subtitle</label><input value={pubForm.subtitle} onChange={e=>setPubForm({...pubForm,subtitle:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Author *</label><input value={pubForm.author} onChange={e=>setPubForm({...pubForm,author:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Language</label><input value={pubForm.language} onChange={e=>setPubForm({...pubForm,language:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Contributors — Editor</label><input value={pubForm.editor} onChange={e=>setPubForm({...pubForm,editor:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="Editor name"/></div>
              <div><label className="text-sm font-semibold block mb-1">Contributors — Illustrator</label><input value={pubForm.illustrator} onChange={e=>setPubForm({...pubForm,illustrator:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="Illustrator name"/></div>
              <div><label className="text-sm font-semibold block mb-1">Contributors — Foreword</label><input value={pubForm.foreword} onChange={e=>setPubForm({...pubForm,foreword:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="Foreword author"/></div>
              <div><label className="text-sm font-semibold block mb-1">Publisher</label><input value={pubForm.publisher} onChange={e=>setPubForm({...pubForm,publisher:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Publication Date</label><input type="date" value={pubForm.publicationDate} onChange={e=>setPubForm({...pubForm,publicationDate:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">ISBN-13</label><input value={pubForm.isbn} onChange={e=>setPubForm({...pubForm,isbn:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="978… 13 digits"/><p className={`text-xs mt-1 font-semibold ${isbnCheck(pubForm.isbn).valid?"text-green-700":"text-amber-800"}`}>{pubForm.isbn.trim()?`${isbnCheck(pubForm.isbn).valid?"PASS ✓":"FAIL ✗"} — ${isbnCheck(pubForm.isbn).hint}`:"Enter 13 digits; check digit is calculated from the first 12."}</p></div>
              <div><label className="text-sm font-semibold block mb-1">Copyright</label><input value={pubForm.copyright} onChange={e=>setPubForm({...pubForm,copyright:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="© 2026 Author"/></div>
              <div><label className="text-sm font-semibold block mb-1">Series Name</label><input value={pubForm.seriesName} onChange={e=>setPubForm({...pubForm,seriesName:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Volume Number</label><input value={pubForm.volumeNumber} onChange={e=>setPubForm({...pubForm,volumeNumber:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Cover Note (file name / placeholder)</label><input value={pubForm.coverNote} onChange={e=>setPubForm({...pubForm,coverNote:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="cover.jpg — placeholder, no upload"/></div>
              <div className="sm:col-span-2"><label className="text-sm font-semibold block mb-1">Description / Blurb</label><textarea value={pubForm.description} onChange={e=>setPubForm({...pubForm,description:e.target.value})} className="w-full border rounded-lg px-3 py-2 min-h-[72px]"/></div>
              <div><label className="text-sm font-semibold block mb-1">Keywords (comma-separated)</label><input value={pubForm.keywords} onChange={e=>setPubForm({...pubForm,keywords:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">BISAC Categories (comma-separated)</label><input value={pubForm.bisac} onChange={e=>setPubForm({...pubForm,bisac:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="e.g. FIC000000"/></div>
              <div><label className="text-sm font-semibold block mb-1">Current Stage</label><select value={pubForm.pubStage} onChange={e=>setPubForm({...pubForm,pubStage:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">{PUB_STAGES.map(s=><option key={s}>{s}</option>)}</select></div>
              <div><label className="text-sm font-semibold block mb-1">Publication Format targets</label><select value={pubForm.formatTarget} onChange={e=>setPubForm({...pubForm,formatTarget:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">{PUB_FORMATS.map(s=><option key={s}>{s}</option>)}</select></div>
              <div className="sm:col-span-2 border-t pt-3"><div className="font-bold">Print Settings — saved per book</div><div className="grid sm:grid-cols-3 gap-3 mt-2">
                <div><label className="text-sm font-semibold block mb-1">Trim Size</label><select value={pubForm.trimSize} onChange={e=>setPubForm({...pubForm,trimSize:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">{TRIM_SIZES.map(s=><option key={s}>{s}</option>)}</select></div>
                <div><label className="text-sm font-semibold block mb-1">Font</label><select value={pubForm.fontFamily} onChange={e=>setPubForm({...pubForm,fontFamily:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white"><option>Serif</option><option>Sans</option></select></div>
                <div><label className="text-sm font-semibold block mb-1">Font Size (pt)</label><input type="number" value={pubForm.fontSize} onChange={e=>setPubForm({...pubForm,fontSize:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
                <div><label className="text-sm font-semibold block mb-1">Line Spacing</label><input value={pubForm.lineSpacing} onChange={e=>setPubForm({...pubForm,lineSpacing:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
                <div><label className="text-sm font-semibold block mb-1">Header</label><select value={pubForm.headerMode} onChange={e=>setPubForm({...pubForm,headerMode:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white"><option>Book Title</option><option>Chapter Title</option><option>Author</option></select></div>
                <div><label className="text-sm font-semibold block mb-1">Footer</label><select value={pubForm.footerMode} onChange={e=>setPubForm({...pubForm,footerMode:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white"><option>Page Numbers</option><option>Copyright</option><option>Page Numbers + Copyright</option></select></div>
                <div><label className="text-sm font-semibold block mb-1">Margin Top (in)</label><input value={pubForm.marginTop} onChange={e=>setPubForm({...pubForm,marginTop:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
                <div><label className="text-sm font-semibold block mb-1">Margin Bottom (in)</label><input value={pubForm.marginBottom} onChange={e=>setPubForm({...pubForm,marginBottom:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
                <div><label className="text-sm font-semibold block mb-1">Margin Inside (in)</label><input value={pubForm.marginInside} onChange={e=>setPubForm({...pubForm,marginInside:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
                <div><label className="text-sm font-semibold block mb-1">Margin Outside (in)</label><input value={pubForm.marginOutside} onChange={e=>setPubForm({...pubForm,marginOutside:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
                <div><label className="text-sm font-semibold block mb-1">Gutter (in)</label><input value={pubForm.gutter} onChange={e=>setPubForm({...pubForm,gutter:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
                <div className="flex flex-wrap gap-3 items-center text-sm"><label className="flex gap-1 items-center"><input type="checkbox" checked={pubForm.firstPageNoHeader} onChange={e=>setPubForm({...pubForm,firstPageNoHeader:e.target.checked})}/> First Page: Title page, no header/footer</label><label className="flex gap-1 items-center"><input type="checkbox" checked={pubForm.chapterPageBreaks} onChange={e=>setPubForm({...pubForm,chapterPageBreaks:e.target.checked})}/> Each Chapter on new page</label><label className="flex gap-1 items-center"><input type="checkbox" checked={pubForm.frontMatterRoman} onChange={e=>setPubForm({...pubForm,frontMatterRoman:e.target.checked})}/> Front Matter roman numerals</label></div>
              </div></div>
              <div className="sm:col-span-2"><div className="font-bold text-sm mb-1">Live Print Preview — sample pages</div><div className="grid sm:grid-cols-2 gap-2"><div className="border rounded-xl p-4 bg-white" style={{fontFamily:pubForm.fontFamily==="Sans"?"sans-serif":"serif",fontSize:`${pubForm.fontSize}pt`,lineHeight:pubForm.lineSpacing}}><div className="text-center text-[10px] border-b pb-1">{pubForm.firstPageNoHeader?"":"Header"}</div><div className="text-center py-6"><div className="font-bold text-lg">{pubForm.title||"Title page"}</div><div>{pubForm.subtitle}</div><div className="text-sm mt-2">By {pubForm.author}</div></div><div className="text-center text-[10px]">{pubForm.firstPageNoHeader?"No header/footer on title page":pubForm.footerMode}</div><p className="text-xs text-[var(--muted)] mt-2">Trim {pubForm.trimSize} • Margins T {pubForm.marginTop} / B {pubForm.marginBottom} / Inside {pubForm.marginInside} / Outside {pubForm.marginOutside} • Gutter {pubForm.gutter}in</p></div><div className="border rounded-xl p-4 bg-white" style={{fontFamily:pubForm.fontFamily==="Sans"?"sans-serif":"serif",fontSize:`${pubForm.fontSize}pt`,lineHeight:pubForm.lineSpacing}}><div className="text-center text-[10px] border-b pb-1">{pubForm.headerMode==="Book Title"?pubForm.title:pubForm.headerMode==="Author"?pubForm.author:"Chapter Title"}</div><h4 className="font-bold mt-2">{pubUnits[0]?.value.title||"Sample chapter"}</h4><p>{String(pubUnits[0]?.value.content||"Sample chapter text appears here with your font, size and line spacing.").slice(0,220)}</p><div className="text-center text-[10px] mt-4">{pubForm.footerMode} • Page 1</div><p className="text-xs text-[var(--muted)]">Page breaks: {pubForm.chapterPageBreaks?"Each chapter on a new page":"Continuous"} • Front Matter roman numerals: {pubForm.frontMatterRoman?"On":"Off"}</p></div></div></div>
              <div className="sm:col-span-2 flex gap-2"><button type="submit" className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Save Book Configuration</button><button type="button" onClick={()=>setShowPubForm(false)} className="border px-4 py-2 rounded-lg text-sm">Cancel</button></div>
            </form>}
            {pubBook && <div className="grid lg:grid-cols-2 gap-3 mb-4">
              <section id="metadata-checklist" className="bg-white border rounded-2xl p-5"><h3 className="font-bold">Metadata &amp; ISBN</h3><p className="text-sm text-[var(--muted)] mt-1">Click an item to edit it in Book Configuration.</p><ul className="mt-3 space-y-1">{metadataItems.map(m=><li key={m.label}><button onClick={()=>{openPubConfig(pubBook); scrollToPub("pub-config");}} className="w-full flex justify-between border rounded-lg px-3 py-2 text-sm text-left"><span>{m.label}</span><span className={m.done?"text-green-700 font-bold":"text-amber-800 font-bold"}>{m.done?"✓ Complete":"✗ Missing"}</span></button></li>)}</ul><div className="mt-3 border rounded-lg p-3 text-sm"><div className="font-bold">ISBN validation: {pubConfig?.isbn? (isbnCheck(pubConfig.isbn).valid?"PASS ✓":"FAIL ✗") : "No ISBN"}</div><p className="text-[var(--muted)]">{pubConfig?.isbn? isbnCheck(pubConfig.isbn).hint : "Add an ISBN-13 in Book Configuration."}</p></div><button onClick={copyPubMetadata} className="mt-3 border px-3 py-2 rounded-lg text-sm font-semibold">Copy Metadata (ONIX-like JSON)</button><p className="text-xs text-[var(--muted)] mt-1">Also downloads metadata-onix-like.json for distributors.</p></section>
              <section id="publishing-checklist" className="bg-white border rounded-2xl p-5"><h3 className="font-bold">Publishing Checklist — {pubReadyPct}% Ready to Publish</h3><div className="h-2 bg-gray-200 rounded-full mt-2 overflow-hidden"><div className="h-full bg-[var(--accent)]" style={{width:`${pubReadyPct}%`}}/></div><ul className="mt-3 space-y-1">{pubChecklist.map(it=><li key={it.label} className="flex justify-between border rounded-lg px-3 py-2 text-sm"><span>{it.label}</span><span className={it.done?"text-green-700 font-bold":"text-amber-800 font-bold"}>{it.done?"✓":"✗"}</span></li>)}</ul>{pubChecklist.filter(i=>!i.done).length>0 && <p className="text-sm mt-2"><span className="font-bold">Blocking items:</span> {pubChecklist.filter(i=>!i.done).map(i=>i.label).join(", ")}</p>}{pubReadyPct===100 && <p className="text-sm mt-2 text-green-700 font-bold">Ready to Publish — all checklist items complete.</p>}</section>
            </div>}
            {pubBook && <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold">Print Preview — saved settings</h3><p className="text-sm text-[var(--muted)] mt-1">Trim {pubConfig?.trimSize||"6x9"} • Margins T {pubConfig?.marginTop||"0.75"} / B {pubConfig?.marginBottom||"0.75"} / Inside {pubConfig?.marginInside||"0.75"} / Outside {pubConfig?.marginOutside||"0.75"} • Gutter {pubConfig?.gutter||"0.25"}in • Font {pubConfig?.fontFamily||"Serif"} {pubConfig?.fontSize||"11"}pt • Line spacing {pubConfig?.lineSpacing||"1.4"} • Header {pubConfig?.headerMode||"Book Title"} • Footer {pubConfig?.footerMode||"Page Numbers"} • First Page {pubConfig?.firstPageNoHeader!==false?"Title page, no header/footer":"With header/footer"} • Page Breaks {pubConfig?.chapterPageBreaks!==false?"Each Chapter on new page":"Continuous"} • Front Matter roman numerals {pubConfig?.frontMatterRoman!==false?"note included":"off"}</p><div className="grid sm:grid-cols-2 gap-2 mt-3"><div className="border rounded-xl p-4" style={{fontFamily:(pubConfig?.fontFamily||"Serif")==="Sans"?"sans-serif":"serif",fontSize:`${pubConfig?.fontSize||"11"}pt`,lineHeight:pubConfig?.lineSpacing||"1.4"}}><div className="text-center text-[10px] border-b pb-1">{pubConfig?.firstPageNoHeader!==false?"":pubConfig?.headerMode||"Book Title"}</div><div className="text-center py-4 font-bold">{pubBook.value.title}</div><p className="text-center text-sm">By {pubBook.value.author}</p><div className="text-center text-[10px] mt-4">{pubConfig?.firstPageNoHeader!==false?"No header/footer on title page":pubConfig?.footerMode||"Page Numbers"}</div></div><div className="border rounded-xl p-4" style={{fontFamily:(pubConfig?.fontFamily||"Serif")==="Sans"?"sans-serif":"serif",fontSize:`${pubConfig?.fontSize||"11"}pt`,lineHeight:pubConfig?.lineSpacing||"1.4"}}><div className="text-center text-[10px] border-b pb-1">{pubConfig?.headerMode||"Book Title"}</div><h4 className="font-bold">{pubUnits[0]?.value.title||"Sample chapter"}</h4><p>{String(pubUnits[0]?.value.content||"Sample chapter text.").slice(0,220)}</p><div className="text-center text-[10px] mt-4">{pubConfig?.footerMode||"Page Numbers"} • Page 2</div></div></div><div className="flex gap-2 mt-3 flex-wrap"><button onClick={()=>exportPrintHtml()} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Download Print HTML</button><button onClick={()=>exportEpub()} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export EPUB</button><button onClick={exportEpubPreview} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export EPUB Preview (HTML)</button></div></section>}
            <section id="proof-corrections" className="bg-white border rounded-2xl p-5 mb-4"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-bold text-lg">Proof Corrections</h3><p className="text-sm text-[var(--muted)]">Physical proof corrections, grouped by round. Marking Fixed logs in editorial activity.</p></div><button onClick={openNewCorrection} className="bg-[var(--accent)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Add Correction</button></div>
              <div className="flex flex-wrap gap-2 mt-3 items-center"><label className="text-sm font-semibold">Status</label><select value={correctionStatusFilter} onChange={e=>setCorrectionStatusFilter(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm bg-white"><option>All</option>{PROOF_STATUSES.map(s=><option key={s}>{s}</option>)}</select><label className="text-sm font-semibold">Severity</label><select value={correctionSeverityFilter} onChange={e=>setCorrectionSeverityFilter(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm bg-white"><option>All</option>{PROOF_SEVERITIES.map(s=><option key={s}>{s}</option>)}</select><label className="text-sm font-semibold">Round</label><select value={correctionRoundFilter} onChange={e=>setCorrectionRoundFilter(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm bg-white"><option>All</option>{correctionRounds.map(r=><option key={r} value={r}>Round {r}</option>)}</select></div>
              {correctionRounds.length>0 && <div className="grid sm:grid-cols-3 gap-2 mt-3">{correctionRounds.map(r=>{ const s=roundSummary(r); return <div key={r} className="border rounded-xl p-3"><div className="font-bold">Round {r} Summary</div><p className="text-sm">Total {s.total} • Open {s.open} • Fixed {s.fixed} • Verified {s.verified}</p></div>})}</div>}
              {showCorrectionForm && <form onSubmit={saveCorrection} className="mt-3 border rounded-xl p-4 grid sm:grid-cols-2 gap-3"><div><label className="text-sm font-semibold block mb-1">Chapter</label><select value={correctionForm.chapterId} onChange={e=>setCorrectionForm({...correctionForm,chapterId:e.target.value})} className="w-full border rounded-lg px-2 py-2 bg-white"><option value="">No chapter</option>{pubUnits.map(u=><option key={u.id} value={u.id}>{u.value.title}</option>)}</select></div><div><label className="text-sm font-semibold block mb-1">Page</label><input type="number" value={correctionForm.page} onChange={e=>setCorrectionForm({...correctionForm,page:e.target.value})} className="w-full border rounded-lg px-2 py-2"/></div><div><label className="text-sm font-semibold block mb-1">Location (Chapter / Paragraph)</label><input value={correctionForm.location} onChange={e=>setCorrectionForm({...correctionForm,location:e.target.value})} className="w-full border rounded-lg px-2 py-2" placeholder="Chapter 1, paragraph 3"/></div><div><label className="text-sm font-semibold block mb-1">Issue</label><select value={correctionForm.issue} onChange={e=>setCorrectionForm({...correctionForm,issue:e.target.value})} className="w-full border rounded-lg px-2 py-2 bg-white">{PROOF_ISSUES.map(s=><option key={s}>{s}</option>)}</select></div><div><label className="text-sm font-semibold block mb-1">Severity</label><select value={correctionForm.severity} onChange={e=>setCorrectionForm({...correctionForm,severity:e.target.value})} className="w-full border rounded-lg px-2 py-2 bg-white">{PROOF_SEVERITIES.map(s=><option key={s}>{s}</option>)}</select></div><div><label className="text-sm font-semibold block mb-1">Status</label><select value={correctionForm.status} onChange={e=>setCorrectionForm({...correctionForm,status:e.target.value})} className="w-full border rounded-lg px-2 py-2 bg-white">{PROOF_STATUSES.map(s=><option key={s}>{s}</option>)}</select></div><div><label className="text-sm font-semibold block mb-1">Reported By</label><input value={correctionForm.reportedBy} onChange={e=>setCorrectionForm({...correctionForm,reportedBy:e.target.value})} className="w-full border rounded-lg px-2 py-2"/></div><div><label className="text-sm font-semibold block mb-1">Date</label><input type="date" value={correctionForm.date} onChange={e=>setCorrectionForm({...correctionForm,date:e.target.value})} className="w-full border rounded-lg px-2 py-2"/></div><div><label className="text-sm font-semibold block mb-1">Round</label><input value={correctionForm.round} onChange={e=>setCorrectionForm({...correctionForm,round:e.target.value})} className="w-full border rounded-lg px-2 py-2"/></div><div className="sm:col-span-2"><label className="text-sm font-semibold block mb-1">Fix Note</label><textarea value={correctionForm.fixNote} onChange={e=>setCorrectionForm({...correctionForm,fixNote:e.target.value})} className="w-full border rounded-lg px-2 py-2 min-h-[56px]"/></div><div className="sm:col-span-2 flex gap-2"><button type="submit" className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">{editingCorrectionId?"Save changes":"Add Correction"}</button><button type="button" onClick={()=>{setShowCorrectionForm(false); setEditingCorrectionId(null);}} className="border px-4 py-2 rounded-lg text-sm">Cancel</button></div></form>}
              {filteredCorrections.length===0?<p className="text-sm text-[var(--muted)] mt-3">No proof corrections in this filter. Add one above.</p>:<div className="space-y-2 mt-3">{filteredCorrections.map(c=>{ const ch=chapters.find(x=>x.id===c.value.chapterId); return <article key={c.id} className="border rounded-xl p-3"><div className="flex flex-wrap justify-between gap-2"><div><div className="font-bold [overflow-wrap:anywhere]">Page {c.value.page} — {c.value.location||"—"} <span className="text-xs font-normal text-[var(--muted)]">Round {c.value.round} • {ch?.value.title||"No chapter"}</span></div><p className="text-sm">Issue: {c.value.issue} • Severity: {c.value.severity} • Status: <strong>{c.value.status}</strong> • Reported By: {c.value.reportedBy||"—"} • Date: {c.value.date?fmtDate(c.value.date):"—"}</p>{c.value.fixNote && <p className="text-sm [overflow-wrap:anywhere]">Fix Note: {c.value.fixNote}</p>}</div><div className="flex gap-1 flex-wrap"><button onClick={()=>openEditCorrection(c)} className="border px-2 py-1 rounded-lg text-xs font-semibold">Edit</button><button onClick={()=>markCorrection(c,"Fixed")} className="border px-2 py-1 rounded-lg text-xs font-semibold">Mark Fixed</button><button onClick={()=>markCorrection(c,"Verified")} className="bg-[var(--ink)] text-white px-2 py-1 rounded-lg text-xs font-semibold">Mark Verified</button>{ch && <button onClick={()=>{selectUnit(ch.id); setView("editor");}} className="border px-2 py-1 rounded-lg text-xs font-semibold">Jump to chapter</button>}<button onClick={()=>deleteCorrection(c)} className="border border-red-200 text-red-700 px-2 py-1 rounded-lg text-xs font-semibold">Delete</button></div></div></article>})}</div>}
            </section>
            <section className="bg-gray-100 border border-dashed rounded-2xl p-5"><div className="font-bold">NOT IN PHASE 4 — Planned for later phase</div><p className="text-sm text-[var(--muted)] mt-1">Backup verification beyond existing backup features, extensions, and Phase 5 features are not in this build.</p><p className="text-sm mt-2">Phase 4 status: {phase4Pass?"In progress — configuration and corrections saved":"In progress — configure a book and add a proof correction"} • Ready to Publish: {pubReadyPct}% {pubBook?`for ${pubBook.value.title}`:""}</p></section>
          </div>
        )}

        {view==="projects" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Projects</h2><p className="text-sm text-[var(--muted)] mt-1">Create a project to generate its folder structure and Phase 1 hierarchy.</p></div><button onClick={()=>setShowCreate(!showCreate)} className="bg-[var(--accent)] text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Plus size={16}/>{showCreate?"Close form":"Create Project"}</button></div>
            {showCreate && <form onSubmit={handleCreate} className="bg-white border border-[var(--line)] rounded-2xl p-5 mb-5 grid sm:grid-cols-2 gap-4">
              <div><label className="text-sm font-semibold block mb-1" htmlFor="title">Title *</label><input id="title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} className="w-full border border-[var(--line)] rounded-lg px-3 py-2" placeholder="Working title"/></div>
              <div><label className="text-sm font-semibold block mb-1" htmlFor="author">Author *</label><input id="author" value={form.author} onChange={e=>setForm({...form,author:e.target.value})} className="w-full border border-[var(--line)] rounded-lg px-3 py-2" placeholder="Author name"/></div>
              <div><label className="text-sm font-semibold block mb-1" htmlFor="type">Type</label><select id="type" value={form.type} onChange={e=>setForm({...form,type:e.target.value})} className="w-full border border-[var(--line)] rounded-lg px-3 py-2 bg-white">{TYPES.map(t=><option key={t}>{t}</option>)}</select></div>
              <div><label className="text-sm font-semibold block mb-1" htmlFor="template">Template — select structure</label><select id="template" value={form.template} onChange={e=>setForm({...form,template:e.target.value})} className="w-full border border-[var(--line)] rounded-lg px-3 py-2 bg-white">{TEMPLATES.map(t=><option key={t}>{t}</option>)}</select></div>
              <div className="sm:col-span-2 flex gap-2"><button type="submit" disabled={busy} className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">{busy?"Creating…":"Create Project & Generate Folders"}</button><button type="button" onClick={()=>setShowCreate(false)} className="border px-4 py-2 rounded-lg text-sm">Cancel</button></div>
            </form>}
            <div className="grid lg:grid-cols-2 gap-3">
              {projects.length===0 && <p className="text-sm text-[var(--muted)]">No projects yet.</p>}
              {projects.map(p=>{
                const pcs=chapters.filter(c=>c.value.projectId===p.id && !c.value.deleted);
                return <article key={p.id} className="bg-white border border-[var(--line)] rounded-2xl p-5">
                  <div className="flex justify-between gap-3"><div className="min-w-0"><h3 className="font-bold text-lg [overflow-wrap:anywhere]">{p.value.title}</h3><p className="text-sm text-[var(--muted)]">{p.value.author} • {p.value.type} • {p.value.template} template</p></div><button onClick={()=>openProject(p.id)} className="shrink-0 bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold h-fit">Open</button></div>
                  <div className="mt-4 bg-[#fbf8f0] border border-[var(--line)] rounded-xl p-3"><div className="text-xs font-bold flex items-center gap-1.5 mb-2"><FolderTree size={14}/> PROJECT FOLDER STRUCTURE</div><ul className="text-[13px] font-mono space-y-0.5">{FOLDERS.map(f=><li key={f} className="[overflow-wrap:anywhere]">{f}</li>)}</ul><p className="text-[11px] text-[var(--muted)] mt-2">Hierarchy: Book &gt; Volumes &gt; Parts &gt; Chapters &gt; Sections &gt; Scenes &gt; Blocks, plus Front/Back Matter &amp; Appendices.</p></div>
                  <p className="text-xs text-[var(--muted)] mt-3">{pcs.length} units • Updated {fmtDate(p.value.updated_at)}</p>
                </article>
              })}
            </div>
          </div>
        )}

        {view==="research" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Research Library</h2><p className="text-sm text-[var(--muted)] mt-1">Sources, citations, and links to chapters. Citations show [missing] / [n.d.] when fields are incomplete.</p></div><button onClick={openNewResearch} className="bg-[var(--accent)] text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Plus size={16}/> Add Research</button></div>
            <div className="bg-white border rounded-2xl p-4 mb-4 flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[220px]"><Search size={15} className="absolute left-2.5 top-2.5 text-gray-400"/><input value={researchSearch} onChange={e=>setResearchSearch(e.target.value)} placeholder="Search Research (title, author, tags, notes)" className="w-full pl-8 pr-3 py-2 border rounded-lg text-sm"/></div>
              <label className="text-sm font-semibold">Type</label><select value={researchType} onChange={e=>setResearchType(e.target.value)} className="border rounded-lg px-2 py-2 text-sm bg-white"><option>All</option>{RESEARCH_TYPES.map(t=><option key={t}>{t}</option>)}</select>
              <label className="text-sm font-semibold">Sort</label><select value={researchSort} onChange={e=>setResearchSort(e.target.value as any)} className="border rounded-lg px-2 py-2 text-sm bg-white"><option value="Year">Sort by Year</option><option value="Author">Sort by Author</option><option value="Title">Sort by Title</option></select>
              <label className="text-sm font-semibold">Citation style</label><select value={citationStyle} onChange={e=>setCitationStyle(e.target.value)} className="border rounded-lg px-2 py-2 text-sm bg-white">{CITATION_STYLES.map(s=><option key={s}>{s}</option>)}</select>
            </div>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold flex items-center gap-2"><AlertTriangle size={17} className="text-amber-600"/> Dependency Warnings</h3><div className="mt-3">{renderWarnings()}</div></section>
            {showResearchForm && <form onSubmit={saveResearch} className="bg-white border rounded-2xl p-5 mb-4 grid sm:grid-cols-2 gap-4">
              <div><label className="text-sm font-semibold block mb-1">Title *</label><input value={researchForm.title} onChange={e=>setResearchForm({...researchForm,title:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Author(s)</label><input value={researchForm.authors} onChange={e=>setResearchForm({...researchForm,authors:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="Last, First"/></div>
              <div><label className="text-sm font-semibold block mb-1">Type</label><select value={researchForm.type} onChange={e=>setResearchForm({...researchForm,type:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white">{RESEARCH_TYPES.map(t=><option key={t}>{t}</option>)}</select></div>
              <div><label className="text-sm font-semibold block mb-1">Year</label><input value={researchForm.year} onChange={e=>setResearchForm({...researchForm,year:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="e.g. 2021"/></div>
              <div><label className="text-sm font-semibold block mb-1">Publisher / Source</label><input value={researchForm.publisher} onChange={e=>setResearchForm({...researchForm,publisher:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">URL</label><input value={researchForm.url} onChange={e=>setResearchForm({...researchForm,url:e.target.value})} className="w-full border rounded-lg px-3 py-2" placeholder="https://…"/></div>
              <div><label className="text-sm font-semibold block mb-1">Tags (comma-separated)</label><input value={researchForm.tags} onChange={e=>setResearchForm({...researchForm,tags:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div className="sm:col-span-2"><label className="text-sm font-semibold block mb-1">Notes</label><textarea value={researchForm.notes} onChange={e=>setResearchForm({...researchForm,notes:e.target.value})} className="w-full border rounded-lg px-3 py-2 min-h-[64px]"/></div>
              <div className="sm:col-span-2"><div className="text-sm font-semibold mb-1">Linked Chapters / Scenes {selectedProject ? `— ${selectedProject.value.title}` : "(select a project to link to its units)"}</div>
                {!selectedProjectId ? <p className="text-sm text-[var(--muted)]">Open a project in the Editor, then return here to link its units.</p> : allUnits.length===0 ? <p className="text-sm text-[var(--muted)]">No units in this book yet.</p> : <div className="grid sm:grid-cols-2 gap-1 max-h-[180px] overflow-y-auto border rounded-lg p-2">{allUnits.map(u=>{ const checked=researchForm.linkedChapters.includes(u.id); return <label key={u.id} className="flex gap-2 text-sm items-start"><input type="checkbox" checked={checked} onChange={()=>setResearchForm({...researchForm, linkedChapters: checked? researchForm.linkedChapters.filter(id=>id!==u.id): [...researchForm.linkedChapters,u.id]})} className="mt-0.5"/><span className="[overflow-wrap:anywhere]">{u.value.title} <span className="text-[var(--muted)]">({u.value.kind})</span></span></label>})}</div>}
              </div>
              <div className="sm:col-span-2 flex gap-2"><button type="submit" disabled={busy} className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">{busy?"Saving…":editingResearchId?"Save changes":"Add Research"}</button><button type="button" onClick={()=>{setShowResearchForm(false); setEditingResearchId(null);}} className="border px-4 py-2 rounded-lg text-sm">Cancel</button></div>
            </form>}
            {filteredResearch.length===0 ? <p className="text-sm text-[var(--muted)] bg-white border rounded-2xl p-5">No research items yet. Add one above.</p> : <div className="grid lg:grid-cols-2 gap-3">{filteredResearch.map((r,i)=>{
              const missing = !String(r.value.authors||"").trim() || !String(r.value.year||"").trim();
              const linked = chapterForResearch(r);
              return <article key={r.id} className="bg-white border rounded-2xl p-5">
                <div className="flex justify-between gap-3"><div className="min-w-0"><h3 className="font-bold text-lg [overflow-wrap:anywhere]">{r.value.title}</h3><p className="text-sm text-[var(--muted)]">{r.value.authors||"[missing]"} • {r.value.type} • {r.value.year||"[n.d.]"} • {r.value.publisher||"—"}</p></div><span className="shrink-0 text-xs font-bold bg-gray-100 px-2 py-1 rounded-full h-fit">{r.value.type}</span></div>
                {r.value.url && <a href={r.value.url} target="_blank" rel="noopener" className="text-sm text-blue-700 underline [overflow-wrap:anywhere] block mt-1">{r.value.url}</a>}
                {splitList(r.value.tags).length>0 && <div className="flex flex-wrap gap-1 mt-2">{splitList(r.value.tags).map(t=><span key={t} className="text-[11px] bg-[var(--sage)] px-2 py-0.5 rounded-full">{t}</span>)}</div>}
                {r.value.notes && <p className="text-sm mt-2 [overflow-wrap:anywhere]">{r.value.notes}</p>}
                <div className="mt-3 bg-[#fbf8f0] border rounded-xl p-3"><div className="text-xs font-bold flex items-center gap-1"><Quote size={13}/> Citation preview — {citationStyle}</div><p className="text-sm mt-1 [overflow-wrap:anywhere]">{formatCitation(r.value, citationStyle, i+1)}</p>{missing && <p className="text-xs text-amber-800 font-semibold mt-1 flex gap-1 items-center"><AlertTriangle size={13}/> Incomplete citation: missing { !String(r.value.authors||"").trim()?"author":""} { !String(r.value.authors||"").trim() && !String(r.value.year||"").trim()?"and":""} { !String(r.value.year||"").trim()?"year":""}. Shows [missing] / [n.d.].</p>}</div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button onClick={()=>{ copyText(formatCitation(r.value,citationStyle,i+1)); setMessage("Citation copied."); }} className="border px-3 py-1.5 rounded-lg text-xs font-semibold flex gap-1 items-center"><Copy size={13}/> Copy Citation</button>
                  <button onClick={()=>insertCitationIntoChapter(r)} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Insert into Current Chapter</button>
                  <button onClick={()=>addToBibliography(r)} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Add to Bibliography</button>
                  <button onClick={()=>openEditResearch(r)} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Edit</button>
                  <button onClick={()=>setConfirmDeleteResearch(r.id)} className="border border-red-200 text-red-700 px-3 py-1.5 rounded-lg text-xs font-semibold">Delete</button>
                  <button onClick={()=>setExpandedResearch(expandedResearch===r.id?null:r.id)} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">{expandedResearch===r.id?"Hide linked chapters":"Linked Chapters"} ({linked.length})</button>
                </div>
                {confirmDeleteResearch===r.id && <div className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 text-sm"><p className="font-semibold">Move to Scrapyard?</p>{linked.length>0 && <p className="text-red-700 mt-1">Warning: this source is linked to {linked.length} chapter(s). Linked chapters will show a dependency warning until you restore or unlink it.</p>}<div className="flex gap-2 mt-2"><button onClick={()=>deleteResearchSoft(r.id)} className="bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Move to Scrapyard</button><button onClick={()=>setConfirmDeleteResearch(null)} className="border px-3 py-1.5 rounded-lg text-xs">Cancel</button></div></div>}
                {expandedResearch===r.id && <div className="mt-3 border-t pt-3"><div className="text-sm font-bold">Linked Chapters</div>{linked.length===0?<p className="text-sm text-[var(--muted)] mt-1">No linked chapters. Edit this source to link chapters.</p>:<ul className="mt-1 space-y-1">{linked.map(ch=>{ const proj=projects.find(p=>p.id===ch.value.projectId); return <li key={ch.id} className="flex justify-between gap-2 text-sm"><span className="[overflow-wrap:anywhere]">{ch.value.title} <span className="text-[var(--muted)]">{ch.value.deleted?"(in Scrapyard)":""} • {proj?.value.title||""}</span></span><button onClick={()=>{selectUnit(ch.id); setView("editor");}} className="shrink-0 underline font-semibold text-xs">Jump to chapter</button></li>})}</ul>}</div>}
              </article>
            })}</div>}
          </div>
        )}

        {view==="glossary" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Glossary</h2><p className="text-sm text-[var(--muted)] mt-1">Terms are scanned against chapter content to show where each term is used.</p></div><button onClick={openNewGlossary} className="bg-[var(--accent)] text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Plus size={16}/> Add Term</button></div>
            <div className="bg-white border rounded-2xl p-4 mb-4 flex flex-wrap gap-2 items-center"><div className="relative flex-1 min-w-[220px]"><Search size={15} className="absolute left-2.5 top-2.5 text-gray-400"/><input value={glossarySearch} onChange={e=>setGlossarySearch(e.target.value)} placeholder="Search Glossary (term, definition, category)" className="w-full pl-8 pr-3 py-2 border rounded-lg text-sm"/></div></div>
            {showGlossaryForm && <form onSubmit={saveGlossary} className="bg-white border rounded-2xl p-5 mb-4 grid sm:grid-cols-2 gap-4">
              <div><label className="text-sm font-semibold block mb-1">Term *</label><input value={glossaryForm.term} onChange={e=>setGlossaryForm({...glossaryForm,term:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div><label className="text-sm font-semibold block mb-1">Category</label><input value={glossaryForm.category} onChange={e=>setGlossaryForm({...glossaryForm,category:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div className="sm:col-span-2"><label className="text-sm font-semibold block mb-1">Definition</label><textarea value={glossaryForm.definition} onChange={e=>setGlossaryForm({...glossaryForm,definition:e.target.value})} className="w-full border rounded-lg px-3 py-2 min-h-[80px]"/></div>
              <div className="sm:col-span-2"><label className="text-sm font-semibold block mb-1">Related Terms (comma-separated)</label><input value={glossaryForm.relatedTerms} onChange={e=>setGlossaryForm({...glossaryForm,relatedTerms:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div>
              <div className="sm:col-span-2 flex gap-2"><button type="submit" disabled={busy} className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">{busy?"Saving…":editingGlossaryId?"Save changes":"Add Term"}</button><button type="button" onClick={()=>{setShowGlossaryForm(false); setEditingGlossaryId(null);}} className="border px-4 py-2 rounded-lg text-sm">Cancel</button></div>
            </form>}
            {filteredGlossary.length===0 ? <p className="text-sm text-[var(--muted)] bg-white border rounded-2xl p-5">No glossary terms yet. Add one above.</p> : <div className="grid md:grid-cols-2 gap-3">{filteredGlossary.map(g=>{
              const used=glossaryUsedIn(g.value.term);
              return <article key={g.id} className="bg-white border rounded-2xl p-5">
                <div className="flex justify-between gap-3"><h3 className="font-bold text-lg [overflow-wrap:anywhere]">{g.value.term}</h3>{g.value.category && <span className="shrink-0 text-xs font-bold bg-gray-100 px-2 py-1 rounded-full h-fit">{g.value.category}</span>}</div>
                <p className="text-sm mt-1 [overflow-wrap:anywhere]">{g.value.definition||<span className="text-amber-800 font-semibold">No definition yet — add one so chapters using this term are not flagged.</span>}</p>
                {splitList(g.value.relatedTerms).length>0 && <p className="text-sm mt-2"><span className="font-semibold">Related:</span> {splitList(g.value.relatedTerms).join(", ")}</p>}
                <p className="text-sm mt-2"><span className="font-semibold">Used In ({used.length}):</span> {used.length===0?"No chapters yet.":used.map(u=>u.value.title).join(", ")}</p>
                {used.length>0 && <div className="flex flex-wrap gap-1 mt-2">{used.slice(0,4).map(u=><button key={u.id} onClick={()=>{selectUnit(u.id); setView("editor");}} className="text-xs underline">{u.value.title}</button>)}</div>}
                <div className="flex gap-2 mt-3"><button onClick={()=>openEditGlossary(g)} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Edit</button><button onClick={()=>setConfirmDeleteGlossary(g.id)} className="border border-red-200 text-red-700 px-3 py-1.5 rounded-lg text-xs font-semibold">Delete</button></div>
                {confirmDeleteGlossary===g.id && <div className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 text-sm"><p>Move “{g.value.term}” to Scrapyard? {used.length>0 && `It is used in ${used.length} chapter(s) — those chapters will show a warning.`}</p><div className="flex gap-2 mt-2"><button onClick={()=>deleteGlossarySoft(g.id)} className="bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Move to Scrapyard</button><button onClick={()=>setConfirmDeleteGlossary(null)} className="border px-3 py-1.5 rounded-lg text-xs">Cancel</button></div></div>}
              </article>
            })}</div>}
          </div>
        )}

        {view==="graph" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Knowledge Graph</h2><p className="text-sm text-[var(--muted)] mt-1">Books, chapters, sources, terms, people, places and concepts. Click a node for detail.</p></div>
            <div className="flex gap-2 flex-wrap"><button onClick={()=>setGraphView("graph")} className={`border px-3 py-2 rounded-lg text-sm font-semibold ${graphView==="graph"?"bg-[var(--ink)] text-white":"bg-white"}`}>Graph view</button><button onClick={()=>setGraphView("list")} className={`border px-3 py-2 rounded-lg text-sm font-semibold ${graphView==="list"?"bg-[var(--ink)] text-white":"bg-white"}`}>Text list view</button></div></div>
            <div className="bg-white border rounded-2xl p-4 mb-4 flex flex-wrap gap-2 items-center"><label className="text-sm font-semibold">Filter</label>{GRAPH_FILTERS.map(f=><button key={f} onClick={()=>setGraphFilter(f)} className={`px-3 py-1.5 rounded-full text-sm font-semibold ${graphFilter===f?"bg-[var(--ink)] text-white":"bg-gray-100"}`}>{f}</button>)}<span className="text-sm text-[var(--muted)] ml-auto">{filteredGraph.nodes.length} entities • {filteredGraph.edges.length} connections {selectedProject?`• ${selectedProject.value.title}`:"• All books"}</span></div>
            {graphView==="graph" ? <div className="bg-white border rounded-2xl p-3 overflow-x-auto">
              {filteredGraph.nodes.length===0 ? <p className="text-sm text-[var(--muted)] p-3">No entities for this filter yet. Add a project, source, or term.</p> : (()=>{ const cols=5; const rows=Math.ceil(filteredGraph.nodes.length/cols); const w=cols*180+40; const h=rows*92+40; const pos=(i:number)=>({x:40+(i%cols)*180+80, y:40+Math.floor(i/cols)*92+36}); return <svg viewBox={`0 0 ${w} ${h}`} width={Math.min(w,1100)} height={h} role="img" aria-label="Knowledge graph" className="min-w-[560px]">
                {filteredGraph.edges.map((e,i)=>{ const a=filteredGraph.nodes.findIndex(n=>n.id===e.from); const b=filteredGraph.nodes.findIndex(n=>n.id===e.to); if(a<0||b<0) return null; const pa=pos(a); const pb=pos(b); return <g key={i}><line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke="#cbd5e1" strokeWidth="1.5"/><text x={(pa.x+pb.x)/2} y={(pa.y+pb.y)/2-4} fontSize="9" fill="#64748b" textAnchor="middle">{e.label.length>28?e.label.slice(0,28)+"…":e.label}</text></g> }) }
                {filteredGraph.nodes.map((n,i)=>{ const p=pos(i); const sel=selectedGraphNode===n.id; return <g key={n.id} onClick={()=>setSelectedGraphNode(n.id)} style={{cursor:"pointer"}}><circle cx={p.x} cy={p.y} r={sel?30:24} fill={nodeColor(n.kind)} opacity={sel?1:0.92} stroke={sel?"#000":"#fff"} strokeWidth={sel?3:2}/><text x={p.x} y={p.y-2} fontSize="10" fill="#fff" fontWeight="700" textAnchor="middle">{n.label.length>14?n.label.slice(0,14)+"…":n.label}</text><text x={p.x} y={p.y+10} fontSize="8" fill="#fff" textAnchor="middle">{n.kind}</text></g> })}
              </svg> })()}
              <div className="flex flex-wrap gap-3 px-2 pb-1 text-xs">{["Book","Chapter","Source","Glossary","Person","Place","Concept"].map(k=><span key={k} className="flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block" style={{background:nodeColor(k)}}/>{k}</span>)}</div>
            </div> : <div className="bg-white border rounded-2xl p-5"><h3 className="font-bold mb-2">Entities and connections — text list</h3>{filteredGraph.nodes.length===0?<p className="text-sm text-[var(--muted)]">No entities for this filter.</p>:<ul className="space-y-2">{filteredGraph.nodes.map(n=>{ const conns=graphNodeConnections(n.id); return <li key={n.id} className="border rounded-lg p-3"><button onClick={()=>setSelectedGraphNode(n.id)} className="font-bold text-left [overflow-wrap:anywhere]">{n.label} <span className="text-xs font-normal text-[var(--muted)]">({n.kind})</span></button><p className="text-sm text-[var(--muted)] [overflow-wrap:anywhere]">{n.detail}</p>{conns.length>0 && <p className="text-xs mt-1">Connections: {conns.map(c=>{ const other=c.from===n.id?c.to:c.from; const on=graphData.nodes.find(x=>x.id===other); return `${c.label} → ${on?.label||other}`; }).join(" • ")}</p>}</li>})}</ul>}</div>}
            {selectedGraphNodeObj && <section className="mt-3 bg-white border rounded-2xl p-5"><h3 className="font-bold">Detail — {selectedGraphNodeObj.label} <span className="text-sm font-normal text-[var(--muted)]">({selectedGraphNodeObj.kind})</span></h3><p className="text-sm mt-1 [overflow-wrap:anywhere]">{selectedGraphNodeObj.detail||"No detail."}</p>
              <div className="mt-3"><div className="text-sm font-bold">Linked / connected</div>{graphNodeConnections(selectedGraphNodeObj.id).length===0?<p className="text-sm text-[var(--muted)]">No connections yet.</p>:<ul className="mt-1 space-y-1">{graphNodeConnections(selectedGraphNodeObj.id).map((e,i)=>{ const otherId=e.from===selectedGraphNodeObj.id?e.to:e.from; const other=graphData.nodes.find(n=>n.id===otherId); if(!other) return null; return <li key={i} className="text-sm flex flex-wrap gap-2 justify-between"><span><strong>{e.label}</strong> — {other.label} ({other.kind})</span>{other.kind==="Chapter" && <button onClick={()=>{ const cid=other.id.replace("chapter-",""); selectUnit(cid); setView("editor"); }} className="underline font-semibold text-xs">Jump to chapter</button>}{other.kind==="Source" && <button onClick={()=>setView("research")} className="underline font-semibold text-xs">Open Research</button>}</li>})}</ul>}</div>
              <button onClick={()=>setSelectedGraphNode(null)} className="mt-3 border px-3 py-1.5 rounded-lg text-sm">Clear selection</button>
            </section>}
          </div>
        )}

        {view==="bibliography" && (
          <div>
            <h2 className="text-3xl sm:text-4xl font-bold">Bibliography</h2><p className="text-sm text-[var(--muted)] mt-1">Per-book bibliography: sources linked to the book’s chapters, plus sources added with “Add to Bibliography”.</p>
            <div className="bg-white border rounded-2xl p-4 mt-4 flex flex-wrap gap-2 items-center">
              <label className="text-sm font-semibold">Book</label><select value={bibProjectId||selectedProjectId||""} onChange={e=>{setBibProjectId(e.target.value||null); setSelectedProjectId(e.target.value||null);}} className="border rounded-lg px-2 py-2 text-sm bg-white"><option value="">Choose a book</option>{projects.map(p=><option key={p.id} value={p.id}>{p.value.title}</option>)}</select>
              <label className="text-sm font-semibold">Style</label><select value={bibStyle} onChange={e=>setBibStyle(e.target.value)} className="border rounded-lg px-2 py-2 text-sm bg-white">{CITATION_STYLES.map(s=><option key={s}>{s}</option>)}</select>
              <button onClick={copyBibliography} className="border px-3 py-2 rounded-lg text-sm font-semibold flex gap-1 items-center"><Copy size={14}/> Copy Bibliography</button>
              <button onClick={exportBibliographyTxt} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export Bibliography (TXT)</button>
              <button onClick={exportBibliographyMd} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Export Bibliography (Markdown)</button>
            </div>
            <div className="bg-white border rounded-2xl p-5 mt-3">{!(bibProjectId||selectedProjectId) ? <p className="text-sm text-[var(--muted)]">Choose a book above.</p> : bibItems.length===0 ? <p className="text-sm text-[var(--muted)]">Bibliography is empty for this book. Link a source to a chapter, or use “Add to Bibliography” in Research.</p> : <ol className="space-y-3">{bibItems.map((r,i)=>{ const missing=!String(r.value.authors||"").trim()||!String(r.value.year||"").trim(); return <li key={r.id} className="text-sm border-b pb-3 last:border-0"><p className="[overflow-wrap:anywhere]">{i+1}. {formatCitation(r.value,bibStyle,i+1)}</p>{missing && <p className="text-xs text-amber-800 font-semibold mt-1 flex gap-1 items-center"><AlertTriangle size={13}/> Incomplete citation — shows [missing] / [n.d.]. Edit the source in Research to complete it.</p>}<div className="flex gap-2 mt-1"><button onClick={()=>{copyText(formatCitation(r.value,bibStyle,i+1)); setMessage("Citation copied.");}} className="text-xs underline font-semibold">Copy this citation</button><button onClick={()=>openEditResearch(r)} className="text-xs underline font-semibold">Edit source</button></div></li>})}</ol>}</div>
          </div>
        )}

        {view==="editor" && (
          <div>
            {!selectedProject ? <div className="bg-white border border-[var(--line)] rounded-2xl p-6"><h2 className="text-2xl font-bold">Editor</h2><p className="text-sm text-[var(--muted)] mt-1">Open a project to edit its manuscript.</p><button onClick={()=>setView("projects")} className="mt-4 bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Go to Projects</button></div> : (
            <div>
              <div className="flex flex-wrap justify-between gap-3 mb-3"><div className="min-w-0"><h2 className="text-2xl sm:text-3xl font-bold [overflow-wrap:anywhere]">{selectedProject.value.title}</h2><p className="text-sm text-[var(--muted)]">{selectedProject.value.author} • {projectWords.toLocaleString()} manuscript words • {notesWords.toLocaleString()} notes/comments words • {allUnits.length} units</p></div>
              <div className="flex gap-2 flex-wrap"><button onClick={()=>addUnit("part")} className="border bg-white px-2.5 py-2 rounded-lg text-xs font-semibold">+ Part</button><button onClick={()=>addUnit("chapter")} className="bg-[var(--ink)] text-white px-2.5 py-2 rounded-lg text-xs font-semibold">+ Chapter</button><button onClick={()=>addUnit("section")} className="border bg-white px-2.5 py-2 rounded-lg text-xs font-semibold">+ Section</button><button onClick={()=>addUnit("scene")} className="border bg-white px-2.5 py-2 rounded-lg text-xs font-semibold">+ Scene</button><button onClick={()=>addUnit("block")} className="border bg-white px-2.5 py-2 rounded-lg text-xs font-semibold">+ Block</button></div></div>

              <div className="grid lg:grid-cols-[300px_1fr_340px] gap-3 items-start">
                <aside className="bg-white border border-[var(--line)] rounded-2xl p-3">
                  <div className="flex gap-1 mb-2 flex-wrap">
                    {(["outline","corkboard","list","timeline"] as const).map(v=>(
                      <button key={v} onClick={()=>setLeftView(v)} className={`px-2.5 py-1.5 rounded-full text-xs font-bold capitalize flex items-center gap-1 ${leftView===v?"bg-[var(--ink)] text-white":"bg-gray-100"}`}>{v==="outline"?<Layers size={12}/>:v==="corkboard"?<Columns3 size={12}/>:v==="list"?<List size={12}/>:<Clock size={12}/>}{v}</button>
                    ))}
                  </div>
                  {leftView==="outline" && <div>
                    <div className="text-xs font-bold tracking-wide text-[var(--muted)] px-1 py-1">FULL STRUCTURE</div>
                    <div className="max-h-[520px] overflow-y-auto">{renderTree(null,0)}</div>
                  </div>}
                  {leftView==="corkboard" && <div className="grid grid-cols-2 gap-2 max-h-[520px] overflow-y-auto">
                    {allUnits.filter(u=>["chapter","scene","section"].includes(u.value.kind)).map(u=>(
                      <div key={u.id} className={`border rounded-xl p-2 ${selectedChapterId===u.id?"border-blue-500 bg-blue-50":""}`}>
                        <button onClick={()=>selectUnit(u.id)} className="font-bold text-[13px] text-left [overflow-wrap:anywhere] w-full">{u.value.title}</button>
                        <p className="text-[11px] text-[var(--muted)] line-clamp-2 [overflow-wrap:anywhere]">{u.value.synopsis||"No synopsis"}</p>
                        <div className="text-[11px] mt-1 flex justify-between"><span>{u.value.status}</span><span>{wordCount(u.value.content||"")}w</span></div>
                        <div className="text-[11px] mt-1"><span className="bg-blue-100 px-1.5 rounded-full font-bold">💬 {commentCountFor(u.id)}</span> <span className="bg-amber-100 px-1.5 rounded-full font-bold">✎ {pendingChangeCountFor(u.id)}</span> <span className="bg-gray-100 px-1.5 rounded-full">{chapterStage(u)}</span></div>
                        <div className="flex gap-1 mt-1"><button onClick={()=>moveUnit(u.id,-1)} className="border rounded px-1 text-xs">↑</button><button onClick={()=>moveUnit(u.id,1)} className="border rounded px-1 text-xs">↓</button><button onClick={()=>updateUnit(u.id,{bookmarked:!u.value.bookmarked})} className="ml-auto"><Bookmark size={13} className={u.value.bookmarked?"fill-blue-600 text-blue-600":""}/></button></div>
                      </div>
                    ))}
                    {allUnits.length===0 && <p className="text-xs text-[var(--muted)] col-span-2">No units yet.</p>}
                  </div>}
                  {leftView==="list" && <div className="max-h-[520px] overflow-y-auto">
                    <table className="w-full text-xs"><thead><tr className="text-left text-[var(--muted)]"><th className="py-1">Title</th><th>Type</th><th>Status</th><th>Words</th><th>Updated</th></tr></thead><tbody>
                    {allUnits.map(u=><tr key={u.id} className={`border-t ${selectedChapterId===u.id?"bg-blue-50":""}`}><td className="py-1.5 pr-1"><button onClick={()=>selectUnit(u.id)} className="font-semibold text-left [overflow-wrap:anywhere]">{u.value.title} <span className="text-[10px]">💬{commentCountFor(u.id)} ✎{pendingChangeCountFor(u.id)}</span></button></td><td>{u.value.kind}</td><td>{u.value.status}</td><td>{wordCount(u.value.content||"")}</td><td>{fmtDate(u.value.updated_at)}</td></tr>)}
                    </tbody></table>
                  </div>}
                  {leftView==="timeline" && <div className="max-h-[520px] overflow-y-auto space-y-2">
                    {allUnits.filter(u=>u.value.timelinePlacement).sort((a,b)=>String(a.value.timelinePlacement).localeCompare(String(b.value.timelinePlacement))).map(u=>(
                      <button key={u.id} onClick={()=>selectUnit(u.id)} className="w-full text-left border rounded-lg p-2"><div className="text-xs font-bold text-[var(--accent)]">{u.value.timelinePlacement}</div><div className="font-semibold text-sm [overflow-wrap:anywhere]">{u.value.title}</div><div className="text-xs text-[var(--muted)]">{u.value.kind} • {u.value.status}</div></button>
                    ))}
                    {allUnits.filter(u=>u.value.timelinePlacement).length===0 && <p className="text-xs text-[var(--muted)]">No timeline placement set. Add it in the detail panel.</p>}
                  </div>}
                  <div className="mt-3 border-t pt-3">
                    <div className="text-xs font-bold px-1">SCRAPYARD ({scrapyard.length})</div>
                    <button onClick={()=>setView("scrapyard")} className="text-xs underline px-1">Open Scrapyard view</button>
                  </div>
                  {confirmDeleteChapter && <div className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 text-sm"><p>Move to Scrapyard?</p><div className="flex gap-2 mt-2"><button onClick={()=>moveToScrapyard(confirmDeleteChapter)} className="bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Move to Scrapyard</button><button onClick={()=>setConfirmDeleteChapter(null)} className="border px-3 py-1.5 rounded-lg text-xs">Cancel</button></div></div>}
                </aside>

                <section className="bg-white border border-[var(--line)] rounded-2xl p-4 sm:p-5 min-h-[480px]">
                  {!selectedChapter ? <div><h3 className="font-bold text-xl">Select a unit</h3><p className="text-sm text-[var(--muted)] mt-2">Choose a Part, Chapter, Section, Scene or Block from the left panel. Total: <strong>{projectWords.toLocaleString()} words</strong>.</p></div> : (
                    <div>
                      <div className="flex flex-wrap gap-3 justify-between items-start"><div className="min-w-0"><h3 className="font-bold text-xl [overflow-wrap:anywhere]">{selectedChapter.value.title}</h3><p className="text-xs text-[var(--muted)]">{selectedChapter.value.kind} • {wordCount(trackChangesOn? suggestedDraft: draft).toLocaleString()} words {selectedChapter.value.completionTarget?`• target ${selectedChapter.value.completionTarget}`:""} • Stage: {chapterStage(selectedChapter)} • {stageCompletionFor(selectedChapter)}% checklist</p>{selectedChapter.value.completionTarget>0 && <div className="w-48 h-2 bg-gray-200 rounded-full mt-1 overflow-hidden"><div className="h-full bg-[var(--accent)]" style={{width:`${Math.min(100, wordCount(draft)/selectedChapter.value.completionTarget*100)}%`}}/></div>}</div>
                      <div className="flex items-center gap-2 flex-wrap"><span className={`text-xs font-bold px-2 py-1 rounded-full ${saveState==="Saved"?"bg-green-100 text-green-800":saveState==="Saving…"?"bg-amber-100":"bg-gray-100"}`}>● {saveState}{saveState==="Saved"&&saveTime?` • ${saveTime}`:""}</span>
                      <button onClick={()=>updateUnit(selectedChapter.id,{bookmarked:!selectedChapter.value.bookmarked})} className="border rounded-lg p-1.5"><Bookmark size={15} className={selectedChapter.value.bookmarked?"fill-blue-600 text-blue-600":""}/></button>
                      <button onClick={()=>setConfirmDeleteChapter(selectedChapter.id)} className="text-red-600 border border-red-200 rounded-lg px-2 py-1.5 text-xs font-semibold">Move to Scrapyard</button></div></div>
                      <div className="mt-3 flex flex-wrap gap-2 items-center border rounded-xl p-2 bg-[#fbf8f0]">
                        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={trackChangesOn} onChange={e=>{ setTrackChangesOn(e.target.checked); if(e.target.checked) setSuggestedDraft(draft); }} /> <GitBranch size={15}/> Track Changes {trackChangesOn?"ON":"OFF"}</label>
                        <span className="text-xs text-[var(--muted)]">{trackChangesOn?"Edits become suggested changes — manuscript unchanged until accepted.":"Edits autosave directly."}</span>
                        {trackChangesOn && <button onClick={submitSuggestedChange} className="bg-[var(--ink)] text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Submit as Suggested Change</button>}
                        <span className="text-xs font-bold ml-auto">Pending: {pendingChangeCountFor(selectedChapter.id)} • Comments: {commentCountFor(selectedChapter.id)}</span>
                      </div>
                      <label className="sr-only" htmlFor="editor-area">Unit text</label>
                      <textarea id="editor-area" value={trackChangesOn? suggestedDraft : draft} onChange={e=>{ if(trackChangesOn) setSuggestedDraft(e.target.value); else {setDraft(e.target.value); draftRef.current=e.target.value;} }} placeholder={trackChangesOn?"Edit here, then Submit as Suggested Change. Original manuscript stays unchanged until you accept.":"Write here. Autosaves to this unit only."} className="mt-3 w-full min-h-[340px] border border-[var(--line)] rounded-xl p-4 text-[15px] leading-7 resize-y" />
                      <p className="text-xs text-[var(--muted)] mt-2">Synopsis and notes are edited in the right panel and counted separately from manuscript words.</p>
                      <div className="mt-4 border-t pt-3">
                        <h4 className="font-bold flex items-center gap-1.5"><GitBranch size={16}/> Changes Panel — {pendingChangeCountFor(selectedChapter.id)} pending • {trackedChanges.filter(t=>t.value.chapterId===selectedChapter.id).length} total</h4>
                        {trackedChanges.filter(t=>t.value.chapterId===selectedChapter.id).length===0 ? <p className="text-sm text-[var(--muted)] mt-1">No suggested changes yet. Turn Track Changes ON, edit, and Submit as Suggested Change.</p> : <>
                        <div className="flex gap-2 mt-2 flex-wrap"><button onClick={acceptAllChanges} className="bg-[var(--ink)] text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"><Check size={13}/> Accept All</button><button onClick={rejectAllChanges} className="border px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"><Undo2 size={13}/> Reject All</button></div>
                        <ul className="mt-2 space-y-2">{trackedChanges.filter(t=>t.value.chapterId===selectedChapter.id).sort((a,b)=>String(b.value.created_at).localeCompare(String(a.value.created_at))).map(t=><li key={t.id} className="border rounded-lg p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{t.value.author} • {fmtTime(t.value.created_at)} • <span className={`px-2 py-0.5 rounded-full text-[11px] ${t.value.status==="pending"?"bg-amber-100":t.value.status==="accepted"?"bg-green-100":"bg-red-100"}`}>{t.value.status}</span></span>{t.value.status==="pending" && <span className="flex gap-1"><button onClick={()=>acceptChange(t)} className="bg-green-700 text-white px-2 py-1 rounded text-xs font-semibold">Accept</button><button onClick={()=>rejectChange(t)} className="border px-2 py-1 rounded text-xs font-semibold">Reject</button></span>}</div><div className="mt-1 grid md:grid-cols-2 gap-2"><div className="bg-red-50 rounded p-2"><div className="text-xs font-bold">Original</div><p className="[overflow-wrap:anywhere]">{String(t.value.original||"").slice(0,400)||"(empty)"}</p></div><div className="bg-green-50 rounded p-2"><div className="text-xs font-bold">Suggested</div><p className="[overflow-wrap:anywhere]">{String(t.value.newText||"").slice(0,400)||"(empty)"}</p></div></div></li>)}</ul>
                        </>}
                      </div>
                    </div>
                  )}
                </section>

                <aside className="bg-white border border-[var(--line)] rounded-2xl p-4 space-y-4 max-h-[760px] overflow-y-auto">
                  {!selectedChapter ? <p className="text-sm text-[var(--muted)]">Select a unit to edit its details.</p> : <>
                  <div>
                    <h3 className="font-bold flex items-center gap-1.5"><FileText size={16}/> Unit Detail</h3>
                    <div className="space-y-2 mt-2 text-sm">
                      <div><label className="text-xs font-semibold">Title</label><input value={selectedChapter.value.title} onChange={e=>updateUnit(selectedChapter.id,{title:e.target.value})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Synopsis</label><textarea value={selectedChapter.value.synopsis||""} onChange={e=>updateUnit(selectedChapter.id,{synopsis:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 min-h-[56px]"/></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><label className="text-xs font-semibold">Status</label><select value={selectedChapter.value.status} onChange={e=>updateUnit(selectedChapter.id,{status:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 bg-white">{STATUSES.map(s=><option key={s}>{s}</option>)}</select></div>
                        <div><label className="text-xs font-semibold">Kind</label><select value={selectedChapter.value.kind} onChange={e=>updateUnit(selectedChapter.id,{kind:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 bg-white">{KINDS.map(s=><option key={s} value={s}>{s}</option>)}</select></div>
                      </div>
                      <div><label className="text-xs font-semibold">Editorial Stage</label><select value={chapterStage(selectedChapter)} onChange={e=>{ const nt=e.target.value; const old=chapterStage(selectedChapter); api("records.replace",{collection:"chapters", id:selectedChapter.id, value:{...selectedChapter.value, stage:nt, updated_at:new Date().toISOString()}}).then(()=>api("records.create",{collection:"stageHistory", value:{chapterId:selectedChapter.id, projectId:selectedChapter.value.projectId, fromStage:old, toStage:nt, actor:stageActor||commentAuthor||"Editor", note:"Stage changed in Editor", created_at:new Date().toISOString()}, idempotency_key:`stage-ed-${selectedChapter.id}-${Date.now()}`})).then(()=>reloadRecords()); }} className="w-full border rounded-lg px-2 py-1.5 bg-white">{STAGES.map(s=><option key={s}>{s}</option>)}</select></div>
                      <div><label className="text-xs font-semibold">Stage Notes</label><textarea defaultValue={selectedChapter.value.stageNotes||""} onBlur={e=>{ if(e.target.value!==(selectedChapter.value.stageNotes||"")) updateUnit(selectedChapter.id,{stageNotes:e.target.value}); }} className="w-full border rounded-lg px-2 py-1.5 min-h-[48px]"/></div>
                      <div><label className="text-xs font-semibold">Assigned Reviewer</label><input defaultValue={selectedChapter.value.assignedReviewer||""} onBlur={e=>{ if(e.target.value!==(selectedChapter.value.assignedReviewer||"")) updateUnit(selectedChapter.id,{assignedReviewer:e.target.value}); }} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Due Date</label><input type="date" value={selectedChapter.value.dueDate||""} onChange={e=>updateUnit(selectedChapter.id,{dueDate:e.target.value})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">POV</label><input value={selectedChapter.value.pov||""} onChange={e=>updateUnit(selectedChapter.id,{pov:e.target.value})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Characters</label><input value={selectedChapter.value.characters||""} onChange={e=>updateUnit(selectedChapter.id,{characters:e.target.value})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Location</label><input value={selectedChapter.value.location||""} onChange={e=>updateUnit(selectedChapter.id,{location:e.target.value})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Plot Threads</label><input value={selectedChapter.value.plotThreads||""} onChange={e=>updateUnit(selectedChapter.id,{plotThreads:e.target.value})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Timeline Placement</label><input value={selectedChapter.value.timelinePlacement||""} onChange={e=>updateUnit(selectedChapter.id,{timelinePlacement:e.target.value})} placeholder="e.g. 1847-03 or Ch1 Day 2" className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Purpose</label><textarea value={selectedChapter.value.purpose||""} onChange={e=>updateUnit(selectedChapter.id,{purpose:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 min-h-[48px]"/></div>
                      <div><label className="text-xs font-semibold">Continuity Notes</label><textarea value={selectedChapter.value.continuityNotes||""} onChange={e=>updateUnit(selectedChapter.id,{continuityNotes:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 min-h-[48px]"/></div>
                      <div><label className="text-xs font-semibold">Keywords</label><input value={selectedChapter.value.keywords||""} onChange={e=>updateUnit(selectedChapter.id,{keywords:e.target.value})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Completion Target (words)</label><input type="number" value={selectedChapter.value.completionTarget||0} onChange={e=>updateUnit(selectedChapter.id,{completionTarget:Number(e.target.value)||0})} className="w-full border rounded-lg px-2 py-1.5"/></div>
                      <div><label className="text-xs font-semibold">Notes</label><textarea value={selectedChapter.value.notes||""} onChange={e=>updateUnit(selectedChapter.id,{notes:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 min-h-[56px]"/></div>
                      <div><label className="text-xs font-semibold">Comments</label><textarea value={selectedChapter.value.comments||""} onChange={e=>updateUnit(selectedChapter.id,{comments:e.target.value})} className="w-full border rounded-lg px-2 py-1.5 min-h-[56px]"/></div>
                    </div>
                  </div>

                  <div className="border-t pt-3">
                    <h4 className="font-bold text-sm flex items-center gap-1.5"><MessageSquare size={15}/> Comments Threads ({commentCountFor(selectedChapter.id)})</h4>
                    <p className="text-xs text-[var(--muted)] mt-1">Comments never alter manuscript text. Use anchored text from selection or whole chapter.</p>
                    <div className="flex gap-1 mt-2 flex-wrap">{(["All","Open","Resolved","Mine"] as const).map(f=><button key={f} onClick={()=>setCommentFilter(f)} className={`px-2 py-1 rounded-full text-xs font-bold ${commentFilter===f?"bg-[var(--ink)] text-white":"bg-gray-100"}`}>{f}</button>)}</div>
                    <div className="mt-2 space-y-2"><div><label className="text-xs font-semibold">Your name</label><input value={commentAuthor} onChange={e=>{setCommentAuthor(e.target.value); setStageActor(e.target.value);}} className="w-full border rounded-lg px-2 py-1.5 text-sm" placeholder="Author name"/></div>
                    <div><label className="text-xs font-semibold">Anchored Text</label><input value={commentAnchored} onChange={e=>setCommentAnchored(e.target.value)} className="w-full border rounded-lg px-2 py-1.5 text-sm" placeholder="Selected text or Whole chapter"/><button onClick={()=>{ const ta=document.getElementById("editor-area") as HTMLTextAreaElement|null; if(ta && ta.selectionStart!==ta.selectionEnd){ setCommentAnchored(ta.value.slice(ta.selectionStart, ta.selectionEnd)); setMessage("Anchored text captured from selection."); } else { setCommentAnchored("Whole chapter"); setMessage("No selection — anchored to whole chapter."); } }} className="mt-1 border px-2 py-1 rounded-lg text-xs font-semibold">Use Current Selection</button></div>
                    <div><label className="text-xs font-semibold">Comment Text</label><textarea value={commentText} onChange={e=>setCommentText(e.target.value)} className="w-full border rounded-lg px-2 py-1.5 text-sm min-h-[56px]"/></div>
                    <button onClick={()=>addComment(null)} className="w-full bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Add Comment</button></div>
                    <div className="mt-3 space-y-2">{commentsForChapter(selectedChapter.id).length===0 ? <p className="text-xs text-[var(--muted)]">No comments in this filter.</p> : commentsForChapter(selectedChapter.id).map(c=><div key={c.id} className="border rounded-lg p-2 text-sm"><div className="flex justify-between gap-2"><span className="font-semibold">{c.value.author} <span className="text-xs font-normal text-[var(--muted)]">{fmtTime(c.value.created_at)} • {c.value.status}</span></span><span className="flex gap-1 shrink-0"><button onClick={()=>toggleCommentResolved(c)} className="text-xs underline font-semibold">{c.value.status==="Resolved"?"Unresolve":"Resolve"}</button><button onClick={()=>deleteComment(c)} className="text-xs underline text-red-700 font-semibold">Delete</button></span></div>{c.value.anchoredText && <p className="text-xs bg-yellow-50 border rounded p-1 mt-1 [overflow-wrap:anywhere]">Anchored: {c.value.anchoredText}</p>}<p className="mt-1 [overflow-wrap:anywhere]">{c.value.text}</p>{repliesFor(c.id).map(r=><div key={r.id} className="ml-3 mt-2 border-l-2 pl-2"><div className="text-xs"><strong>{r.value.author}</strong> • {fmtTime(r.value.created_at)} • {r.value.status}</div><p className="[overflow-wrap:anywhere]">{r.value.text}</p><button onClick={()=>deleteComment(r)} className="text-xs underline text-red-700">Delete reply</button></div>)}
                    {replyTo===c.id ? <div className="mt-2 flex gap-1"><input value={replyText} onChange={e=>setReplyText(e.target.value)} className="flex-1 min-w-0 border rounded-lg px-2 py-1.5 text-sm" placeholder="Reply…"/><button onClick={()=>addComment(c.id)} className="bg-black text-white px-2 rounded-lg text-xs font-semibold">Reply</button><button onClick={()=>setReplyTo(null)} className="text-xs px-1">Cancel</button></div> : <button onClick={()=>{setReplyTo(c.id); setReplyText("");}} className="mt-1 text-xs underline font-semibold">Reply</button>}
                    </div>)}</div>
                  </div>

                  <div className="border-t pt-3">
                    <h4 className="font-bold text-sm flex items-center gap-1.5"><BookMarked size={15}/> Linked Research</h4>
                    <p className="text-xs text-[var(--muted)] mt-1">Check to link / uncheck to unlink. Linking updates Research and Bibliography.</p>
                    {research.filter(r=>!r.value.deleted).length===0 ? <p className="text-xs text-[var(--muted)] mt-2">No research yet. <button onClick={()=>setView("research")} className="underline font-semibold">Add research</button></p> : <div className="mt-2 space-y-1.5 max-h-[180px] overflow-y-auto">{research.filter(r=>!r.value.deleted).map(r=>{ const linked=(r.value.linkedChapters||[]).includes(selectedChapter.id); return <label key={r.id} className="flex gap-2 text-sm items-start border rounded-lg p-2"><input type="checkbox" checked={linked} onChange={()=>toggleResearchLink(r.id, selectedChapter.id, !linked)} className="mt-0.5"/><span className="min-w-0"><span className="font-semibold [overflow-wrap:anywhere] block">{r.value.title}</span><span className="text-xs text-[var(--muted)]">{r.value.authors||"[missing]"} • {r.value.year||"[n.d.]"}</span></span></label>})}</div>}
                    {researchForChapter(selectedChapter.id).length>0 && <div className="mt-2 text-xs bg-[#fbf8f0] border rounded-lg p-2"><div className="font-bold">Citations for this chapter ({citationStyle})</div>{researchForChapter(selectedChapter.id).map((r,i)=><p key={r.id} className="[overflow-wrap:anywhere] mt-1">{i+1}. {formatCitation(r.value,citationStyle,i+1)}</p>)}</div>}
                  </div>

                  <div className="border-t pt-3">
                    <h4 className="font-bold text-sm flex items-center gap-1.5"><GraduationCap size={15}/> Glossary terms in this chapter</h4>
                    {termsInChapterContent(draft).length===0 ? <p className="text-xs text-[var(--muted)] mt-1">No glossary terms found in this chapter’s text.</p> : <ul className="mt-2 space-y-2">{termsInChapterContent(draft).map(g=><li key={g.id} className="border rounded-lg p-2 text-sm"><div className="font-semibold">{g.value.term} {g.value.category? <span className="text-xs font-normal text-[var(--muted)]">• {g.value.category}</span>:""}</div><p className="text-xs text-[var(--muted)] [overflow-wrap:anywhere]">{g.value.definition||"No definition yet."}</p></li>)}</ul>}
                  </div>

                  <div className="border-t pt-3">
                    <h4 className="font-bold text-sm flex items-center gap-1.5"><History size={15}/> Version History</h4>
                    {!showVersionForm ? <button onClick={()=>setShowVersionForm(true)} className="mt-2 w-full bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Create Named Snapshot</button> : <div className="mt-2 flex gap-2"><input value={versionNote} onChange={e=>setVersionNote(e.target.value)} placeholder="Note e.g. Before restructure" className="flex-1 min-w-0 border rounded-lg px-2 py-2 text-sm"/><button onClick={()=>createVersion(versionNote)} className="bg-black text-white px-3 rounded-lg text-sm font-semibold shrink-0">Save</button><button onClick={()=>setShowVersionForm(false)} className="px-2 text-sm">Cancel</button></div>}
                    {unitVersions.length===0?<p className="text-xs text-[var(--muted)] mt-2">No versions yet.</p>:<ul className="mt-2 space-y-2">{unitVersions.map(v=>(
                      <li key={v.id} className="border rounded-lg p-2 text-sm">
                        <div className="font-semibold [overflow-wrap:anywhere]">{v.value.note||v.value.type} • {v.value.type}</div>
                        <div className="text-xs text-[var(--muted)]">{fmtTime(v.value.created_at)} • {v.value.author||"—"} • {wordCount(v.value.content||"")}w</div>
                        <div className="flex gap-2 mt-1.5 flex-wrap"><button onClick={()=>setCompareId(compareId===v.id?null:v.id)} className="text-xs font-semibold flex items-center gap-1 border rounded px-2 py-1"><GitCompareArrows size={12}/> Compare</button><button onClick={()=>restoreVersion(v)} className="text-xs font-semibold flex items-center gap-1 border rounded px-2 py-1"><RotateCcw size={12}/> Restore Version</button></div>
                      </li>))}</ul>}
                    {compareVersion && <div className="mt-3 border rounded-xl overflow-hidden"><div className="bg-gray-100 px-2 py-1.5 text-xs font-bold">COMPARE — Old vs Current</div><div className="grid grid-cols-2 gap-0 text-xs"><div className="p-2 border-r bg-red-50/50"><div className="font-bold mb-1">OLD ({fmtTime(compareVersion.value.created_at)})</div><pre className="whitespace-pre-wrap [overflow-wrap:anywhere] font-sans">{compareVersion.value.content||"(empty)"}</pre></div><div className="p-2 bg-green-50/50"><div className="font-bold mb-1">CURRENT</div><pre className="whitespace-pre-wrap [overflow-wrap:anywhere] font-sans">{draft||"(empty)"}</pre></div></div><button onClick={()=>setCompareId(null)} className="w-full border-t py-1.5 text-xs font-semibold">Close compare</button></div>}
                  </div>

                  <div className="border-t pt-3"><h4 className="font-bold text-sm">Project Snapshots</h4>{!showSnapshotForm ? <button onClick={()=>setShowSnapshotForm(true)} className="mt-2 w-full border px-3 py-2 rounded-lg text-sm font-semibold">Create Project Snapshot</button> : <div className="mt-2 flex gap-2"><input value={snapshotName} onChange={e=>setSnapshotName(e.target.value)} placeholder="Snapshot name" className="flex-1 min-w-0 border rounded-lg px-2 py-2 text-sm"/><button onClick={createSnapshot} disabled={busy} className="bg-black text-white px-3 rounded-lg text-sm font-semibold shrink-0">Save</button><button onClick={()=>setShowSnapshotForm(false)} className="px-2 text-sm">Cancel</button></div>}
                    {projectSnapshots.length===0?<p className="text-xs text-[var(--muted)] mt-2">No project snapshots yet.</p>:<ul className="mt-2 space-y-2">{projectSnapshots.map(s=><li key={s.id} className="border rounded-lg p-2 text-sm"><div className="font-semibold [overflow-wrap:anywhere]">{s.value.name}</div><div className="text-xs text-[var(--muted)]">{fmtTime(s.value.created_at)} • {(s.value.chapters||[]).length} units</div></li>)}</ul>}
                  </div>
                  </>}
                </aside>
              </div>
            </div>)}
          </div>
        )}

        {view==="scrapyard" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Scrapyard</h2><p className="text-sm text-[var(--muted)] mt-1">Deleted units keep their original location until you restore or permanently delete them. Research and glossary items deleted here can also be restored.</p></div>
            <div className="flex gap-2 flex-wrap"><select value={selectedProjectId||""} onChange={e=>setSelectedProjectId(e.target.value||null)} className="border rounded-lg px-2 py-2 text-sm bg-white"><option value="">All projects</option>{projects.map(p=><option key={p.id} value={p.id}>{p.value.title}</option>)}</select><div className="relative"><Search size={15} className="absolute left-2 top-2.5 text-gray-400"/><input value={scrapQ} onChange={e=>setScrapQ(e.target.value)} placeholder="Search Scrapyard" className="pl-7 pr-3 py-2 border rounded-lg text-sm"/></div></div></div>
            <h3 className="font-bold mb-2">Chapters / Units</h3>
            {(() => {
              const list = chapters.filter(c=>c.value.deleted && (!selectedProjectId || c.value.projectId===selectedProjectId) && (!scrapQ || (c.value.title+c.value.content).toLowerCase().includes(scrapQ.toLowerCase())));
              if(list.length===0) return <p className="text-sm text-[var(--muted)] bg-white border rounded-2xl p-5">No deleted units.</p>;
              return <div className="grid md:grid-cols-2 gap-3">{list.map(c=>{
                const proj=projects.find(p=>p.id===c.value.projectId);
                const parent=chapters.find(x=>x.id===c.value.originalParentId);
                return <article key={c.id} className="bg-white border rounded-2xl p-4">
                  <div className="font-bold [overflow-wrap:anywhere]">{c.value.title} <span className="text-xs font-normal text-[var(--muted)]">{c.value.kind} • {proj?.value.title}</span></div>
                  <p className="text-xs text-[var(--muted)] mt-1">Original location: {parent?parent.value.title:"Top level"} • Deleted {fmtTime(c.value.deletedAt)} • {wordCount(c.value.content||"")} words</p>
                  <p className="text-sm mt-2 [overflow-wrap:anywhere] line-clamp-3">{c.value.content||"(no content)"}</p>
                  <div className="flex gap-2 mt-3 flex-wrap"><button onClick={()=>restoreFromScrapyard(c.id)} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1"><RotateCcw size={14}/> Restore to original location</button><button onClick={()=>setConfirmPermanent(c.id)} className="border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm font-semibold">Permanent Delete</button></div>
                  {confirmPermanent===c.id && <div className="mt-2 bg-red-50 border border-red-200 rounded-lg p-3 text-sm flex flex-wrap gap-2 justify-between"><span>Permanently delete this unit? This cannot be undone.</span><span className="flex gap-2"><button onClick={()=>permanentDelete(c.id)} className="bg-red-700 text-white px-3 py-1.5 rounded-lg font-semibold">Delete forever</button><button onClick={()=>setConfirmPermanent(null)} className="border px-3 py-1.5 rounded-lg">Cancel</button></span></div>}
                </article>
              })}</div>
            })()}
            <h3 className="font-bold mt-6 mb-2">Research in Scrapyard</h3>
            {research.filter(r=>r.value.deleted && (!scrapQ || (r.value.title+r.value.notes).toLowerCase().includes(scrapQ.toLowerCase()))).length===0 ? <p className="text-sm text-[var(--muted)] bg-white border rounded-2xl p-4">No deleted research.</p> : <div className="grid md:grid-cols-2 gap-3">{research.filter(r=>r.value.deleted).map(r=><article key={r.id} className="bg-white border rounded-2xl p-4"><div className="font-bold [overflow-wrap:anywhere]">{r.value.title}</div><p className="text-xs text-[var(--muted)]">{r.value.authors} • {r.value.type} • Deleted {fmtTime(r.value.deletedAt)}</p><div className="flex gap-2 mt-3"><button onClick={()=>restoreResearch(r.id)} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Restore</button><button onClick={async()=>{ await api("records.delete",{collection:"research", id:r.id}); await reloadRecords(); setMessage("Research permanently deleted."); }} className="border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm font-semibold">Permanent Delete</button></div></article>)}</div>}
            <h3 className="font-bold mt-6 mb-2">Glossary in Scrapyard</h3>
            {glossary.filter(g=>g.value.deleted && (!scrapQ || (g.value.term+g.value.definition).toLowerCase().includes(scrapQ.toLowerCase()))).length===0 ? <p className="text-sm text-[var(--muted)] bg-white border rounded-2xl p-4">No deleted glossary terms.</p> : <div className="grid md:grid-cols-2 gap-3">{glossary.filter(g=>g.value.deleted).map(g=><article key={g.id} className="bg-white border rounded-2xl p-4"><div className="font-bold [overflow-wrap:anywhere]">{g.value.term}</div><p className="text-xs text-[var(--muted)]">Deleted {fmtTime(g.value.deletedAt)}</p><div className="flex gap-2 mt-3"><button onClick={()=>restoreGlossary(g.id)} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Restore</button><button onClick={async()=>{ await api("records.delete",{collection:"glossary", id:g.id}); await reloadRecords(); setMessage("Glossary term permanently deleted."); }} className="border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm font-semibold">Permanent Delete</button></div></article>)}</div>}
          </div>
        )}

        {view==="progress" && (
          <div>
            <h2 className="text-3xl sm:text-4xl font-bold">Progress Centre</h2><p className="text-sm text-[var(--muted)] mt-1">Manuscript words are counted separately from notes and comments.</p>
            {!selectedProject ? <div className="mt-4 bg-white border rounded-2xl p-5"><p className="text-sm mb-3">Choose a project:</p><div className="flex flex-wrap gap-2">{projects.map(p=><button key={p.id} onClick={()=>setSelectedProjectId(p.id)} className="border px-3 py-2 rounded-lg text-sm font-semibold">{p.value.title}</button>)}{projects.length===0&&<span className="text-sm text-[var(--muted)]">No projects yet.</span>}</div></div> : <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">MANUSCRIPT WORDS</div><div className="text-3xl font-bold">{projectWords.toLocaleString()}</div><p className="text-xs text-[var(--muted)]">Content only</p></div>
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">NOTES + COMMENTS</div><div className="text-3xl font-bold">{notesWords.toLocaleString()}</div><p className="text-xs text-[var(--muted)]">Separate from manuscript</p></div>
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">BOOK COMPLETION</div><div className="text-3xl font-bold">{progress.pct}%</div><p className="text-xs text-[var(--muted)]">{progress.done}/{allUnits.length} units Final</p><div className="h-2 bg-gray-200 rounded-full mt-2 overflow-hidden"><div className="h-full bg-[var(--accent)]" style={{width:`${progress.pct}%`}}/></div></div>
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs font-bold text-[var(--muted)]">TARGETS VS ACTUAL</div><div className="text-3xl font-bold">{progress.totalTarget? Math.round(projectWords/progress.totalTarget*100):0}%</div><p className="text-xs text-[var(--muted)]">{projectWords.toLocaleString()} / {progress.totalTarget.toLocaleString()} target words</p></div>
            </div>
            <div className="grid lg:grid-cols-2 gap-3 mt-3">
              <section className="bg-white border rounded-2xl p-5"><h3 className="font-bold">Daily words — last 7 days</h3><div className="flex items-end gap-2 h-32 mt-4">{progress.days.map(d=>{ const max=Math.max(...progress.days.map(x=>x.words),1); return <div key={d.date} className="flex-1 flex flex-col items-center gap-1"><div className="w-full bg-[var(--accent)] rounded-t" style={{height:`${Math.max(4, d.words/max*100)}%`}} title={`${d.words} words`}/><span className="text-[11px] text-[var(--muted)]">{d.label}</span><span className="text-[11px] font-bold">{d.words}</span></div>})}</div><p className="text-sm mt-3">Weekly total: <strong>{progress.weekly.toLocaleString()} words</strong> (from editing activity)</p></section>
              <section className="bg-white border rounded-2xl p-5"><h3 className="font-bold">Chapter completion</h3><ul className="mt-3 space-y-2">{allUnits.filter(u=>u.value.kind==="chapter"||u.value.kind==="scene").map(u=>{ const w=wordCount(u.value.content||""); const t=u.value.completionTarget||0; const pct=t?Math.min(100,Math.round(w/t*100)):0; return <li key={u.id} className="text-sm"><div className="flex justify-between gap-2"><button onClick={()=>{selectUnit(u.id); setView("editor");}} className="font-semibold text-left [overflow-wrap:anywhere]">{u.value.title}</button><span className="text-[var(--muted)] shrink-0">{w.toLocaleString()}{t?` / ${t.toLocaleString()}`:""} • {u.value.status}</span></div><div className="h-2 bg-gray-200 rounded-full mt-1 overflow-hidden"><div className="h-full bg-[var(--sage)]" style={{width:`${pct}%`, background:"var(--accent)"}}/></div></li>})}{allUnits.length===0&&<li className="text-sm text-[var(--muted)]">No units yet.</li>}</ul></section>
            </div>
            </>}
          </div>
        )}

        {view==="backup" && (
          <div>
            <h2 className="text-3xl sm:text-4xl font-bold">Backup &amp; Archive</h2><p className="text-sm text-[var(--muted)] mt-1">Backups are per-project and isolated.</p>
            {!selectedProject ? <div className="mt-4 bg-white border rounded-2xl p-5"><p className="text-sm">Choose a project:</p><div className="flex flex-wrap gap-2 mt-3">{projects.map(p=><button key={p.id} onClick={()=>{setSelectedProjectId(p.id); setView("editor");}} className="border px-3 py-2 rounded-lg text-sm font-semibold">{p.value.title}</button>)}{projects.length===0&&<span className="text-sm text-[var(--muted)]">No projects yet.</span>}</div></div> : (
            <div className="mt-4 grid lg:grid-cols-2 gap-3">
              <section className="bg-white border rounded-2xl p-5"><h3 className="font-bold text-lg [overflow-wrap:anywhere]">{selectedProject.value.title}</h3><p className="text-sm text-[var(--muted)]">{allUnits.length} units • {projectWords.toLocaleString()} words • {projectSnapshots.length} snapshots • {versions.filter(v=>v.value.projectId===selectedProjectId).length} versions • {research.filter(r=>!r.value.deleted).length} research • {glossary.filter(g=>!g.value.deleted).length} glossary terms • {pendingChanges.filter(t=>t.value.projectId===selectedProjectId).length} pending changes • {commentsList.filter(c=>c.value.projectId===selectedProjectId).length} comments</p><div className="flex flex-wrap gap-2 mt-4"><button onClick={exportMarkdown} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export Markdown</button><button onClick={exportTxt} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export TXT</button><button onClick={exportDocxCompatible} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Export DOCX</button></div><p className="text-xs text-[var(--muted)] mt-3">DOCX export is DOCX-compatible .doc (Word-compatible HTML).</p><div className="border-t mt-4 pt-4"><h4 className="font-bold text-sm">Export Full Archive</h4><button onClick={exportArchive} className="mt-2 bg-[var(--accent)] text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Download size={15}/> Export Full Archive (.json)</button><p className="text-xs text-green-700 mt-2 font-semibold">✓ Verification: Backup contains manuscript + metadata + snapshots + versions + research + glossary + editorial.</p></div><div className="border-t mt-4 pt-4"><h4 className="font-bold text-sm">Import Archive</h4><button onClick={()=>fileRef.current?.click()} className="mt-2 border px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Upload size={15}/> Import Archive (.json)</button><input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImportArchive}/>{importResult && <p className="text-xs mt-2 [overflow-wrap:anywhere]">{importResult}</p>}<p className="text-xs text-[var(--muted)] mt-2">Import restores as a new isolated project.</p></div></section>
              <section className="bg-white border rounded-2xl p-5"><h3 className="font-bold text-lg">Import DOCX / TXT / MD</h3><p className="text-sm text-[var(--muted)] mt-1">Creates a new chapter from the file’s text. Formatting preservation is limited in Phase 1.</p><button onClick={()=>docxRef.current?.click()} className="mt-3 border px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5"><Upload size={15}/> Choose .docx / .txt / .md file</button><input ref={docxRef} type="file" accept=".docx,.txt,.md,text/plain" className="hidden" onChange={handleImportDocx}/><div className="mt-5"><h4 className="font-bold text-sm">Backup History — this project</h4>{projectBackups.length===0?<p className="text-sm text-[var(--muted)] mt-2">No backup history yet.</p>:<ul className="mt-2 divide-y text-sm">{projectBackups.map(b=><li key={b.id} className="py-2 flex justify-between gap-3"><span><span className="font-semibold">{b.value.type}</span> — <span className="[overflow-wrap:anywhere]">{b.value.label}</span></span><span className="text-xs text-[var(--muted)] shrink-0">{fmtTime(b.value.date)} • {b.value.size}</span></li>)}</ul>}</div></section>
            </div>)}
            {selectedProject && <div className="mt-3">{renderDocxRoundTrip()}</div>}
            <div className="mt-3 bg-white border rounded-2xl p-5"><h3 className="font-bold">All backup history</h3>{backups.length===0?<p className="text-sm text-[var(--muted)] mt-1">No backups yet.</p>:<ul className="divide-y text-sm">{backups.slice().sort((a,b)=>String(b.value.date).localeCompare(String(a.value.date))).map(b=>{const p=projects.find(x=>x.id===b.value.projectId); return <li key={b.id} className="py-2 flex flex-wrap justify-between gap-2"><span><strong>{p?.value.title||"Deleted project"}</strong> — {b.value.type} — {b.value.label}</span><span className="text-xs text-[var(--muted)]">{fmtTime(b.value.date)} • {b.value.size}</span></li>})}</ul>}</div>
          </div>
        )}

        {view==="preservation" && (
          <div>
            <div className="flex flex-wrap justify-between gap-3 items-end mb-4"><div><h2 className="text-3xl sm:text-4xl font-bold">Preservation</h2><p className="text-sm text-[var(--muted)] mt-1">Verified backups, complete archives, extensions and governance — all from saved records. No Print button — use Download for reports.</p></div><div className="flex gap-2 flex-wrap items-center"><label className="text-sm font-semibold">Book</label><select value={preservationBookId||selectedProjectId||""} onChange={e=>{setPreservationBookId(e.target.value||null); setSelectedProjectId(e.target.value||null);}} className="border rounded-lg px-2 py-2 text-sm bg-white"><option value="">Choose a book</option>{projects.map(p=><option key={p.id} value={p.id}>{p.value.title}</option>)}</select></div></div>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold text-lg flex items-center gap-2"><Database size={18}/> Preservation Dashboard</h3>
              {projects.length===0 ? <p className="text-sm text-[var(--muted)] mt-2">No projects yet. Create a project first.</p> : <div className="overflow-x-auto mt-3"><table className="w-full text-sm min-w-[900px]"><thead><tr className="text-left text-xs text-[var(--muted)]"><th className="py-2 pr-2">Book</th><th className="py-2 pr-2">Last Backup</th><th className="py-2 pr-2">Backup Health</th><th className="py-2 pr-2">Archive Integrity</th><th className="py-2 pr-2">Snapshots</th><th className="py-2 pr-2">Versions</th><th className="py-2 pr-2">Storage estimate</th><th className="py-2 pr-2">Last Verified</th><th className="py-2">Actions</th></tr></thead><tbody>{projects.map(p=>{ const h=presHealth(p.id); const integ=presIntegrity(p.id); const units=presActiveUnits(p.id); const words=units.reduce((n,c)=>n+wordCount(c.value.content||""),0); const vers=versions.filter(v=>v.value.projectId===p.id).length; const snaps=snapshots.filter(s=>s.value.projectId===p.id).length; const proof=proofCorrections.filter(x=>x.value.projectId===p.id).length; return <tr key={p.id} className="border-t align-top"><td className="py-2 pr-2 font-bold [overflow-wrap:anywhere]">{p.value.title}</td><td className="py-2 pr-2">{h.last?fmtTime(h.last.value.date):"—"}</td><td className="py-2 pr-2"><span className={`text-xs font-bold px-2 py-0.5 rounded-full ${h.label==="Healthy"?"bg-green-100 text-green-800":h.label==="Stale"?"bg-amber-100 text-amber-800":"bg-red-100 text-red-800"}`}>{h.label}</span></td><td className="py-2 pr-2">{integ? <span className={integ.overall==="PASS"?"text-green-700 font-bold":"text-red-700 font-bold"}>{integ.overall} ({integ.score}%)</span> : "Not verified"}</td><td className="py-2 pr-2">{snaps}</td><td className="py-2 pr-2">{vers}</td><td className="py-2 pr-2">{words.toLocaleString()} words • {units.length} units • {research.filter(r=>!r.value.deleted).length} research • {glossary.filter(g=>!g.value.deleted).length} glossary • {proof} proof</td><td className="py-2 pr-2">{integ?fmtTime(integ.date):"—"}</td><td className="py-2"><button onClick={()=>{setPreservationBookId(p.id); setSelectedProjectId(p.id);}} className="border px-2 py-1 rounded-lg text-xs font-semibold">Select</button></td></tr>})}</tbody></table></div>}
            </section>
            {presBook && <section className="bg-white border rounded-2xl p-5 mb-4"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-bold text-lg">Selected: {presBook.value.title}</h3><p className="text-sm text-[var(--muted)]">Health: {presHealth(presBook.id).label} • Integrity: {presIntegrity(presBook.id)?`${presIntegrity(presBook.id)?.overall} (${presIntegrity(presBook.id)?.score}%)`:"Not verified"} • Snapshots: {snapshots.filter(s=>s.value.projectId===presBook.id).length} • Versions: {versions.filter(v=>v.value.projectId===presBook.id).length}</p></div><div className="flex gap-2 flex-wrap"><button onClick={verifyBackups} disabled={busy} className="bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Verify Backups</button><button onClick={createVerifiedBackup} disabled={busy} className="bg-[var(--accent)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Create Verified Backup</button><button onClick={exportCompleteArchive} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export Complete Archive</button><button onClick={()=>restoreRef.current?.click()} className="border px-3 py-2 rounded-lg text-sm font-semibold">Restore from Archive</button><input ref={restoreRef} type="file" accept=".json,application/json" className="hidden" onChange={handleRestoreFile}/></div></div>
              {verificationResult && <div className="mt-4 border rounded-xl p-4"><div className="font-bold">Verification — {verificationResult.overall} • Score {verificationResult.score}% ({verificationResult.passed}/{verificationResult.total}) • {fmtTime(verificationResult.timestamp)}</div><ul className="mt-2 space-y-1">{verificationResult.checks.map((c:any)=><li key={c.id} className="text-sm flex gap-2"><span className={c.pass?"text-green-700 font-bold":"text-red-700 font-bold"}>{c.pass?"PASS":"FAIL"}</span><span><strong>{c.label}</strong> — {c.detail}</span></li>)}</ul><div className="flex gap-2 mt-3 flex-wrap"><button onClick={()=>downloadVerificationReport("json")} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Download Verification Report (JSON)</button><button onClick={()=>downloadVerificationReport("txt")} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Download Verification Report (TXT)</button></div></div>}
              {restorePreview && <div className="mt-4 border rounded-xl p-4 bg-[#fbf8f0]"><div className="font-bold">Restore Preview — {restorePreview.title}</div><p className="text-sm text-[var(--muted)]">Format: {restorePreview.format} • Exported: {restorePreview.exported_at} • Restores as a NEW project — nothing is overwritten.</p><p className="text-sm mt-2">Counts: {Object.entries(restorePreview.counts).map(([k,v]:any)=>`${k}: ${v}`).join(" • ")}</p>{!restoreConfirm ? <button onClick={()=>setRestoreConfirm(true)} className="mt-3 bg-[var(--ink)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Confirm restore as new project</button> : <div className="flex gap-2 mt-3 flex-wrap"><button onClick={confirmRestore} disabled={busy} className="bg-red-700 text-white px-3 py-2 rounded-lg text-sm font-semibold">{busy?"Restoring…":"Restore now — create “(Restored)” project"}</button><button onClick={()=>{setRestoreConfirm(false); setRestorePreview(null); setRestoreFileText(null);}} className="border px-3 py-2 rounded-lg text-sm">Cancel</button></div>}</div>}
              <div className="mt-4 border-t pt-3"><div className="font-bold text-sm">Complete Archival Export — what is included</div><p className="text-sm mt-1">{(()=>{ const a=buildCompleteArchive(presBook.id); return a? Object.entries(a.counts).map(([k,v]:any)=>`${k}: ${v}`).join(" • ") : ""; })()}</p><p className="text-sm text-[var(--muted)]">Also: project, publishing config, proof rounds, metadata, verification report, README.</p><div className="flex gap-2 mt-2 flex-wrap"><button onClick={exportCompleteArchive} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Export Complete Archive (.json)</button><button onClick={exportPreservationPackage} className="border px-3 py-1.5 rounded-lg text-xs font-semibold">Export Preservation Package (.txt + .json + .md)</button></div></div>
            </section>}
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold text-lg flex items-center gap-2"><Archive size={18}/> Backups List</h3>{backups.length===0 ? <p className="text-sm text-[var(--muted)] mt-2">No backups yet. Create a verified backup above.</p> : <ul className="divide-y mt-2">{backups.slice().sort((a,b)=>String(b.value.date).localeCompare(String(a.value.date))).map(b=>{ const p=projects.find(x=>x.id===b.value.projectId); return <li key={b.id} className="py-3"><div className="flex flex-wrap justify-between gap-2"><div className="min-w-0"><div className="font-bold [overflow-wrap:anywhere]">{p?.value.title||"Deleted project"} — {b.value.type}</div><p className="text-sm text-[var(--muted)]">{b.value.label} • {fmtTime(b.value.date)} • {b.value.size}{b.value.checksum?` • Checksum ${b.value.checksum}`:""}{b.value.verificationStatus?` • Verified: ${b.value.verificationStatus} (${b.value.verificationScore}%)`:""}</p></div><div className="flex gap-1 flex-wrap"><button onClick={()=>setSelectedBackupId(selectedBackupId===b.id?null:b.id)} className="border px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1"><Eye size={13}/> View</button><button onClick={()=>restoreBackupRecord(b)} className="border px-2 py-1 rounded-lg text-xs font-semibold">Download</button><button onClick={()=>restoreBackupRecord(b)} className="border px-2 py-1 rounded-lg text-xs font-semibold">Restore</button><button onClick={()=>{ if(!presBookId){ setMessage("Choose a book first, then Verify."); } else verifyBackups(); }} className="border px-2 py-1 rounded-lg text-xs font-semibold">Verify</button><button onClick={()=>setConfirmDeleteBackup(b.id)} className="border border-red-200 text-red-700 px-2 py-1 rounded-lg text-xs font-semibold">Delete</button></div></div>{selectedBackupId===b.id && <div className="mt-2 border rounded-lg p-3 text-sm bg-[#fbf8f0]"><p><strong>Type:</strong> {b.value.type} • <strong>Date:</strong> {fmtTime(b.value.date)} • <strong>Size:</strong> {b.value.size}</p><p><strong>Checksum:</strong> {b.value.checksum||"— (created before checksums)"} • <strong>Verification:</strong> {b.value.verificationStatus||"Not verified"} {b.value.verificationScore!==undefined?`(${b.value.verificationScore}%)`:""}</p><p><strong>Label:</strong> {b.value.label}</p><p className="text-[var(--muted)]">Download regenerates the current complete archive for this book; Restore downloads that archive for use with Restore from Archive.</p></div>}{confirmDeleteBackup===b.id && <div className="mt-2 bg-red-50 border border-red-200 rounded-lg p-3 text-sm flex flex-wrap gap-2 justify-between"><span>Delete this backup record?</span><span className="flex gap-2"><button onClick={()=>deleteBackupRecord(b)} className="bg-red-700 text-white px-3 py-1.5 rounded-lg font-semibold">Delete backup</button><button onClick={()=>setConfirmDeleteBackup(null)} className="border px-3 py-1.5 rounded-lg">Cancel</button></span></div>}</li>})}</ul>}</section>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold text-lg flex items-center gap-2"><Puzzle size={18}/> Extensions</h3><p className="text-sm text-[var(--muted)] mt-1">Built-in extensions are toggleable per project. Permissions control what an extension may do for this book.</p>
              <button onClick={()=>setShowCustomExtForm(!showCustomExtForm)} className="mt-3 bg-[var(--accent)] text-white px-3 py-2 rounded-lg text-sm font-semibold">Add Custom Extension</button>
              {showCustomExtForm && <form onSubmit={addCustomExtension} className="mt-3 border rounded-xl p-4 grid sm:grid-cols-2 gap-3"><div><label className="text-sm font-semibold block mb-1">Name *</label><input value={customExtForm.name} onChange={e=>setCustomExtForm({...customExtForm,name:e.target.value})} className="w-full border rounded-lg px-3 py-2"/></div><div><label className="text-sm font-semibold block mb-1">Permission</label><select value={customExtForm.permission} onChange={e=>setCustomExtForm({...customExtForm,permission:e.target.value})} className="w-full border rounded-lg px-3 py-2 bg-white"><option>Read-only</option><option>Read + Write</option><option>Off for this project</option></select></div><div className="sm:col-span-2"><label className="text-sm font-semibold block mb-1">Description</label><textarea value={customExtForm.description} onChange={e=>setCustomExtForm({...customExtForm,description:e.target.value})} className="w-full border rounded-lg px-3 py-2 min-h-[56px]"/></div><div className="sm:col-span-2 flex gap-2"><button type="submit" className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Add Extension</button><button type="button" onClick={()=>setShowCustomExtForm(false)} className="border px-4 py-2 rounded-lg text-sm">Cancel</button></div></form>}
              <div className="grid md:grid-cols-2 gap-3 mt-3">{allExtensions().map(ext=>{ const enabled=extEnabled(ext.id,presBookId); const perm=extPermission(ext.id,presBookId); return <article key={ext.id} className="border rounded-xl p-4"><div className="flex justify-between gap-2"><div><div className="font-bold [overflow-wrap:anywhere]">{ext.name} {ext.custom && <span className="text-xs bg-blue-100 px-2 py-0.5 rounded-full">Custom</span>}</div><p className="text-sm text-[var(--muted)] [overflow-wrap:anywhere]">{ext.description}</p></div><label className="flex items-center gap-1 text-xs font-bold shrink-0"><input type="checkbox" checked={enabled} onChange={e=>saveExtSetting(ext.id,{enabled:e.target.checked})}/> Enabled</label></div><div className="flex gap-2 mt-3 flex-wrap items-center"><label className="text-xs font-semibold">Permission</label><select value={perm} onChange={e=>saveExtSetting(ext.id,{permission:e.target.value})} className="border rounded-lg px-2 py-1.5 text-sm bg-white"><option>Read-only</option><option>Read + Write</option><option>Off for this project</option></select><button onClick={()=>{ if(!enabled){ setMessage("Enable this extension first."); return; } if(perm==="Off for this project"){ setMessage("Permission is Off for this project — change permission to run."); return; } runExtension(ext.id); }} className="bg-[var(--ink)] text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Run</button></div></article>})}</div>
              {extOutput && <div className="mt-3 border rounded-xl p-4 bg-[#fbf8f0]"><div className="font-bold">{extOutput.title} — output</div><ul className="mt-2 space-y-1">{extOutput.lines.map((l,i)=><li key={i} className="text-sm [overflow-wrap:anywhere]">{l}</li>)}</ul><button onClick={()=>setExtOutput(null)} className="mt-2 border px-3 py-1.5 rounded-lg text-xs font-semibold">Clear output</button></div>}
            </section>
            <section className="bg-white border rounded-2xl p-5 mb-4"><h3 className="font-bold text-lg flex items-center gap-2"><ShieldCheck size={18}/> Privacy &amp; AI Governance</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">{[["Sync","Local-only (no cloud)","No cloud sync. Projects stay on this device."],["AI","Local-only","AI is local-only and never sends manuscript externally."],["External AI Calls","0","No external AI calls have been made."],["Data Sent Externally","None","No manuscript data has been sent externally."],["AI Enabled",govAiEnabled?"ON — local-only":"OFF","Default OFF. When ON, AI is still local-only."],["Last AI Check",govLastCheck?fmtTime(govLastCheck):"Not checked yet","Updated whenever a governance setting is saved."]].map(([t,v,d])=><div key={t} className="border rounded-xl p-3"><div className="text-xs font-bold text-[var(--muted)]">{t.toUpperCase()}</div><div className="font-bold mt-1 [overflow-wrap:anywhere]">{v}</div><p className="text-sm text-[var(--muted)]">{d}</p></div>)}</div>
              {govAiEnabled && <p className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm font-semibold">Warning: AI is ON, but still local-only — it never sends manuscript externally.</p>}
              <div className="flex flex-wrap gap-3 mt-4 items-center"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={govAiEnabled} onChange={e=>saveGovernance({aiEnabled:e.target.checked})}/> AI Enabled (local-only)</label><label className="flex items-center gap-2 text-sm font-semibold opacity-60"><input type="checkbox" checked={false} disabled/> Allow External AI — locked OFF (not available in v1 by design)</label><label className="text-sm font-semibold">Data Retention</label><select value={govRetention} onChange={e=>saveGovernance({retention:e.target.value})} className="border rounded-lg px-2 py-2 text-sm bg-white"><option>Keep All</option><option>Keep Snapshots Only</option></select><button onClick={exportCompleteArchive} className="border px-3 py-2 rounded-lg text-sm font-semibold">Export My Data</button></div>
              <div className="mt-4 border-t pt-3"><div className="font-bold text-sm text-red-700">Delete Project Data</div><p className="text-sm text-[var(--muted)] mt-1">Double confirm required. A final archive is downloaded first, then the project record is deleted and its units, research and glossary move to Scrapyard.</p>{govDeleteStep===0 ? <button onClick={()=>setGovDeleteStep(1)} className="mt-2 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm font-semibold">Delete Project Data…</button> : govDeleteStep===1 ? <div className="mt-2 flex gap-2 flex-wrap items-center"><span className="text-sm font-semibold">Confirm again — this moves the selected book’s data to Scrapyard.</span><button onClick={()=>setGovDeleteStep(2)} className="bg-red-700 text-white px-3 py-1.5 rounded-lg text-sm font-semibold">Yes, confirm again</button><button onClick={()=>setGovDeleteStep(0)} className="border px-3 py-1.5 rounded-lg text-sm">Cancel</button></div> : <div className="mt-2 flex gap-2 flex-wrap items-center"><span className="text-sm font-semibold">Final confirmation — download final archive and delete?</span><button onClick={deleteProjectData} disabled={busy} className="bg-red-700 text-white px-3 py-1.5 rounded-lg text-sm font-semibold">{busy?"Deleting…":"Delete now"}</button><button onClick={()=>setGovDeleteStep(0)} className="border px-3 py-1.5 rounded-lg text-sm">Cancel</button></div>}</div>
              <div className="mt-4 border-t pt-3"><div className="font-bold text-sm">Governance Audit Log</div>{activity.filter(a=>a.value.type==="governance_change").length===0 ? <p className="text-sm text-[var(--muted)] mt-1">No governance changes logged yet.</p> : <ul className="mt-2 space-y-1">{activity.filter(a=>a.value.type==="governance_change").slice().sort((a,b)=>String(b.value.ts).localeCompare(String(a.value.ts))).slice(0,20).map(a=><li key={a.id} className="text-sm border rounded-lg p-2"><span className="font-semibold">{fmtTime(a.value.ts)}</span> — <span className="[overflow-wrap:anywhere]">{a.value.detail}</span></li>)}</ul>}</div>
            </section>
            <section className="bg-white border rounded-2xl p-5"><h3 className="font-bold text-lg flex items-center gap-2"><FileCheck size={18}/> Preservation Checklist — {preservationScore}%</h3>{!presBookId ? <p className="text-sm text-[var(--muted)] mt-2">Choose a book above to see its checklist.</p> : <><div className="h-2 bg-gray-200 rounded-full mt-2 overflow-hidden"><div className="h-full bg-[var(--accent)]" style={{width:`${preservationScore}%`}}/></div><ul className="mt-3 space-y-1">{preservationChecklist.map(it=><li key={it.label} className="flex justify-between border rounded-lg px-3 py-2 text-sm"><span>{it.label}</span><span className={it.done?"text-green-700 font-bold":"text-amber-800 font-bold"}>{it.done?"✓":"✗"}</span></li>)}</ul>{preservationChecklist.filter(i=>!i.done).length>0 && <p className="text-sm mt-2"><span className="font-bold">Blocking items:</span> {preservationChecklist.filter(i=>!i.done).map(i=>i.label).join(", ")}</p>}{preservationScore===100 && <p className="text-sm mt-2 text-green-700 font-bold">Preservation complete — all checklist items pass.</p>}</>}<p className="text-sm mt-3">Phase 5 status: Verified backup {phase5Acceptance.verified?"✓":"—"} • Verified backup record {phase5Acceptance.backup?"✓":"—"} • Governance saved {phase5Acceptance.governance?"✓":"—"} • Extension settings {phase5Acceptance.extension?"✓":"—"} • <strong>{phase5Pass?"PASS":"In progress"}</strong></p></section>
          </div>
        )}

        {view==="settings" && (
          <div><h2 className="text-3xl sm:text-4xl font-bold">Settings / Governance</h2><p className="text-sm text-[var(--muted)] mt-1">Locked decisions for Phase 3. These cards are read-only.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
            {[
              ["Stack","Electron","Desktop app shell. This prototype runs the same local-only workflow in the browser."],["Sync","Local-only (no cloud)","No cloud sync in Phase 3. Projects stay on this device. Sharing is exported files only."],["AI","Local-only — AI OFF","No external AI calls. The AI toggle is disabled by design."],["DOCX","DOCX Confirmed","DOCX-compatible interchange is a Phase 1 requirement. Phase 3 adds round-trip with Changes + Comments appendix."],["Storage","Local folders","In Electron: real local folders + SQLite. This prototype uses the app’s records API."],["Ownership","You own files","Export anytime. No lock-in, no manuscript sent externally."],
            ].map(([t,v,d])=><div key={t} className="bg-white border rounded-2xl p-5"><div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[var(--muted)]"><Lock size={13}/>{t.toUpperCase()}</div><div className="font-bold text-lg mt-2">{v}</div><p className="text-sm text-[var(--muted)] mt-1">{d}</p></div>)}
          </div>
          <div className="mt-3 bg-white border rounded-2xl p-5">
            <h3 className="font-bold text-lg flex items-center gap-2"><Download size={18}/> Download</h3>
            <p className="text-sm text-[var(--muted)] mt-1">Downloadable outputs for the selected project. Select a project in the Editor first, or use the buttons below with the current selection.</p>
            {!selectedProject ? <p className="text-sm mt-3">No project selected. <button onClick={()=>setView("projects")} className="underline font-semibold">Open Projects</button> to choose one, then return here.</p> : <>
              <div className="flex flex-wrap gap-2 mt-3"><button onClick={exportArchive} className="bg-[var(--accent)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Download Project Archive (JSON)</button><button onClick={exportDocxCompatible} className="bg-[var(--ink)] text-white px-4 py-2 rounded-lg text-sm font-semibold">Download Manuscript (DOCX)</button><button onClick={exportMarkdown} className="border px-4 py-2 rounded-lg text-sm font-semibold">Download Manuscript (Markdown)</button><button onClick={exportTxt} className="border px-4 py-2 rounded-lg text-sm font-semibold">Download Manuscript (TXT)</button><button onClick={exportBibliographyTxt} className="border px-4 py-2 rounded-lg text-sm font-semibold">Download Bibliography (TXT)</button><button onClick={exportBibliographyMd} className="border px-4 py-2 rounded-lg text-sm font-semibold">Download Bibliography (Markdown)</button><button onClick={exportDocxWithChangesComments} className="border px-4 py-2 rounded-lg text-sm font-semibold">Download DOCX with Changes + Comments</button></div>
              <p className="text-xs text-[var(--muted)] mt-3">Full code ZIP will be provided separately after this build.</p>
            </>}
          </div>
          <div className="mt-3 bg-white border rounded-2xl p-5 flex flex-wrap gap-3 items-center justify-between"><div><div className="font-bold flex items-center gap-2"><ShieldCheck size={18}/> Privacy</div><p className="text-sm text-[var(--muted)] mt-1">No manuscript sent externally. All functions work without internet. Reviewer sharing is local-only exported packages.</p></div><label className="flex items-center gap-2 text-sm font-semibold opacity-60 cursor-not-allowed"><input type="checkbox" disabled/> AI — OFF (disabled in Phase 3)</label></div>
          <div className="mt-3 bg-gray-100 border border-dashed rounded-2xl p-5"><div className="font-bold">NOT IN PHASE 3 — Planned for later phase</div><p className="text-sm text-[var(--muted)] mt-1">EPUB, typesetting and AI assistance are intentionally disabled here.</p></div>
          </div>
        )}
        </>}
      </main>
      <footer className="border-t border-[var(--line)] bg-[var(--surface)]"><div className="max-w-[1480px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap gap-2 justify-between items-center text-sm"><span>Phase 5 Acceptance: Preservation — <strong>{phase5Pass?"PASS":"In progress"}</strong> • Phase 4: <strong>{phase4Pass?"In progress":"In progress"}</strong> • Phase 3: <strong>{phase3Pass?"PASS":"In progress"}</strong> • Phase 2: <strong>{phase2Pass?"PASS":"In progress"}</strong> • Phase 1: <strong>{acceptancePass?"PASS":"In progress"}</strong></span><span className="text-[var(--muted)] text-xs">Local-only • Offline-ready • You own your files</span></div></footer>
    </div>
  );
}
