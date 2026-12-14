import React, { useState } from "react";
import { ChevronDown, ChevronUp, FileText, AlertTriangle, CheckSquare, BookOpen, Layers, Search, Database, ShieldCheck, Printer, ArrowRight, Lock, Check } from "lucide-react";

const capabilities = [
  { n: "01", name: "Long-Form Manuscript Organization", complexity: "High", deps: "Project model, structure tree, series handling", risk: "Deep hierarchy must stay consistent when reordered." },
  { n: "02", name: "Distraction-Free Writing Environment", complexity: "High", deps: "Editor, themes, targets, session tracking", risk: "Editor scope creep; performance on very long chapters." },
  { n: "03", name: "Multiple Manuscript Types & Writing Formats", complexity: "Medium", deps: "Templates, per-type structure rules", risk: "One rigid structure forced onto unlike book types." },
  { n: "04", name: "Modular Chapter & Scene Management", complexity: "High", deps: "Content units, metadata, fiction/nonfiction fields", risk: "Metadata model becomes inconsistent across unit types." },
  { n: "05", name: "Advanced Editing & Revision", complexity: "High", deps: "Tracked changes, comments, DOCX handling", risk: "DOCX fidelity and change-acceptance semantics are hard." },
  { n: "06", name: "Integrated Research Library", complexity: "High", deps: "File storage, metadata, split-screen UI", risk: "Large PDFs/media strain local storage and search." },
  { n: "07", name: "Reference, Citation & Evidence Management", complexity: "High", deps: "Citation styles, footnotes, claim links", risk: "Citation formatting errors damage academic trust." },
  { n: "08", name: "Knowledge, Continuity & Book Bible", complexity: "High", deps: "Entities, glossary, relationships, graph", risk: "Knowledge graph can become noisy without curation rules." },
  { n: "09", name: "Advanced Search & Navigation", complexity: "Medium", deps: "Indexing, saved searches, bookmarks", risk: "Search must stay fast without loading whole projects." },
  { n: "10", name: "Dependency & Relationship Management", complexity: "High", deps: "Relationship graph, warnings, referential checks", risk: "False warnings erode trust; missed breaks lose evidence." },
  { n: "11", name: "Version Control & Snapshots", complexity: "High", deps: "Snapshots, milestones, restore, diff", risk: "Restore must never overwrite approved content silently." },
  { n: "12", name: "Scrapyard, Cut-Bin & Content Recovery", complexity: "Medium", deps: "Soft delete, origin tracking, recovery", risk: "Permanent deletion without clear authorization." },
  { n: "13", name: "Backup, Recovery & Synchronization", complexity: "High", deps: "Backup engine, verification, restore", risk: "Untested backups fail when they are most needed." },
  { n: "14", name: "Data Ownership, Privacy & Portability", complexity: "Medium", deps: "Open formats, full export, privacy disclosure", risk: "Export gaps trap authors despite ownership promise." },
  { n: "15", name: "Offline-First Sync & Storage", complexity: "High", deps: "Local SQLite, conflict model, sync service", risk: "Conflicts resolved silently would violate version protection." },
  { n: "16", name: "Progress & Productivity Management", complexity: "Low", deps: "Counts, targets, reporting", risk: "Counting research/comments as manuscript words misleads." },
  { n: "17", name: "Publishing Project Management & Editorial Governance", complexity: "Medium", deps: "Workflow, approvals, tasks, audit history", risk: "Workflow advances without required approval." },
  { n: "18", name: "Collaboration, Review & Controlled Sharing", complexity: "High", deps: "Roles, per-chapter permissions, comments", risk: "Over-broad sharing exposes the whole manuscript." },
  { n: "19", name: "AI Writing Intelligence & Diagnostics", complexity: "High", deps: "AI governance, local models, consent", risk: "External AI use or training without consent." },
  { n: "20", name: "Typesetting, Compilation, Publishing & Preservation", complexity: "High", deps: "Compilers, presets, validation, proof workflow", risk: "Layout, footnote, and metadata defects at print scale." },
];

const subsystems = [
  { n: "1", title: "Manuscript Studio", body: "Structure, editor, targets, focus modes, and the three-panel workspace. Owns the manuscript hierarchy and writing experience." },
  { n: "2", title: "Research & Knowledge Library", body: "Research items, sources, notes, glossary, entities, timelines, and the knowledge graph. Links evidence to manuscript units." },
  { n: "3", title: "Editorial Workspace", body: "Comments, tracked changes, suggestions, editorial stages, decisions, and approvals. No change is final without human action." },
  { n: "4", title: "Version & Preservation Engine", body: "Snapshots, milestones, chapter-level restore, comparisons, and recovery. Protects approved content from silent overwrite." },
  { n: "5", title: "AI & Diagnostics Engine", body: "LOCKED local-only. Optional diagnostics and suggestions only. Off by default. Local models only — no external AI calls, no manuscript text leaves the device. Every proposal stays separate until explicitly accepted." },
  { n: "6", title: "Publishing & Compilation Engine", body: "Single source to DOCX, RTF, PDF, EPUB, HTML, TXT, Markdown, and print-ready PDF, with presets and validation." },
  { n: "7", title: "Project & Workflow Management", body: "Books, series, statuses, schedules, deadlines, tasks, milestones, and publication checklists." },
  { n: "8", title: "Collaboration & Permissions", body: "Roles, per-chapter access, controlled sharing, reviewer workflows, and attribution for every change." },
  { n: "9", title: "Storage & Synchronization", body: "LOCKED local-only. Local project folders, SQLite, local + external-drive backups, manual archive export/import, and explicit file-copy handling. No cloud sync service in v1. Conflicts between local copies require the user to choose which version wins." },
  { n: "10", title: "Integration & Extension Framework", body: "Scoped extensions, import/export connectors, templates, and custom workflows — with per-project permissions only." },
];

const roadmap = [
  { phase: "Phase 0 — Foundation", objective: "Prove a trustworthy, isolated project can be created, opened, backed up, and exported offline.", scope: "Scaffolding, local storage, project isolation, backup, export basics.", deliverables: "Project model; folder layout; open/close; backup + full export.", acceptance: "Create, open, and export a project offline.", tests: "11 (partial), 13, 17", risks: "Stack or folder-location choice changes later work.", approval: "Stack + storage model" },
  { phase: "Phase 1 — Manuscript Core", objective: "Make organizing, writing, searching, and recovering chapters reliable.", scope: "Organization, editor, chapters/scenes, search, snapshots, scrapyard.", deliverables: "Structure editor; unit metadata; search; snapshots; scrapyard.", acceptance: "Reorder and recover content without loss; work offline.", tests: "1–4, 11", risks: "Editor and hierarchy complexity; premature formatting features.", approval: "Editor scope" },
  { phase: "Phase 2 — Research & Knowledge", objective: "Connect claims to evidence without mixing projects.", scope: "Research library, citations, glossary, knowledge graph, dependency warnings.", deliverables: "Research items; Chicago / APA / MLA / Harvard / IEEE / custom; links.", acceptance: "Source → claim → citation remains connected after export.", tests: "5, 10, 17", risks: "Citation accuracy; graph noise; large-file handling.", approval: "Citation scope" },
  { phase: "Phase 3 — Editorial & Collaboration", objective: "Support governed review without exposing more than intended.", scope: "Editorial stages, tracked changes, DOCX round-trip, sharing.", deliverables: "Stage workflow; comments; accept/reject; per-chapter sharing.", acceptance: "Review history intact; selected changes accepted/rejected.", tests: "6–7", risks: "DOCX fidelity; permission leakage.", approval: "Sharing + roles" },
  { phase: "Phase 4 — Publishing", objective: "Compile one source into trustworthy ebook and print outputs.", scope: "Compilation, typesetting, metadata, validation, proof corrections.", deliverables: "Format compilers; presets; metadata; proof-correction loop.", acceptance: "EPUB navigation + print layout checks pass; proof loop works.", tests: "8–10", risks: "Pagination, fonts, images, and footnote edge cases.", approval: "Preset scope" },
  { phase: "Phase 5 — Local Preservation & Extensions", objective: "Add local backup, archive, and extensions without weakening ownership or privacy. No cloud sync.", scope: "Local backup / archive / import conflicts, full archive, extension framework, local-only AI governance.", deliverables: "Local backup + archive export/import; copy-conflict choice UI; scoped extensions.", acceptance: "Local-copy conflicts require user choice; archive opens outside platform.", tests: "12–16, 18", risks: "Silent overwrite of local copies; extension overreach; local model quality limits.", approval: "LOCKED local-only — final Phase 0 approval pending" },
];

const tests = [
  ["1", "Manuscript Import", "Poorly organized DOCX → headings, chapters, notes preserved; problems reported.", "Phase 1"],
  ["2", "Structural Editing", "Reorder chapters/scenes; content, metadata, links, numbering stay correct.", "Phase 1"],
  ["3", "Version Recovery", "Edit → snapshot → change → restore chapter only; history remains.", "Phase 1"],
  ["4", "Scrapyard Recovery", "Delete scene → recover with content, metadata, original location.", "Phase 1"],
  ["5", "Research & Citation", "PDF → note → claim link → citation; connection survives export.", "Phase 2"],
  ["6", "Editorial Workflow", "Send chapter for review; accept/reject selected changes; history intact.", "Phase 3"],
  ["7", "DOCX Round-Trip", "Export → external edit → re-import; unsupported features reported, not discarded.", "Phase 3"],
  ["8", "EPUB Compilation", "Navigation, links, metadata, notes, images, tables, front/back matter verified.", "Phase 4"],
  ["9", "Print Production", "Trim, margins, gutter, pagination, headers/footers, fonts verified.", "Phase 4"],
  ["10", "Physical Proof Corrections", "Print-page correction → manuscript location → approved → revised proof.", "Phase 4"],
  ["11", "Offline Operation", "Create, edit, search, research, snapshot, and export with no internet.", "Phase 0–1"],
  ["12", "Synchronization", "Conflicting edits on two devices are identified and require resolution.", "Phase 5"],
  ["13", "Data Portability", "Complete project package opens outside the platform.", "Phase 0 / 5"],
  ["14", "Privacy & AI Governance", "AI disabled unless authorized; external use needs approval; no training without consent.", "Phase 5"],
  ["15", "Large Project Performance", "Large manuscript + research library: search, edit, snapshot, compile measured.", "Phase 5"],
  ["16", "Subscription Exit", "After cancellation, local files and complete export remain accessible.", "Phase 5"],
  ["17", "Project Isolation", "Two books keep research, citations, notes, and editorial records separate.", "Phase 0 / 2"],
  ["18", "Extension Permissions", "Extension receives only granted permissions; cannot reach unrelated books.", "Phase 5"],
];

const nav = [
  ["cover", "Cover / Executive Summary"],
  ["phase1", "Phase 1 — Environment"],
  ["phase2", "Phase 2 — Capability Assessment"],
  ["phase3", "Phase 3 — Architecture Blueprint"],
  ["phase4", "Phase 4 — Roadmap"],
  ["tests", "Acceptance Tests Map"],
  ["principles", "Principles & Governance"],
  ["review", "Phase 5 — Owner Review"],
];

function Section({ id, kicker, title, children, defaultOpen = true }: { id: string; kicker: string; title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section id={id} className="bg-[var(--surface)] border border-[var(--line)] rounded-xl overflow-hidden print-block">
      <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[var(--line)] bg-[#fcfbf8]">
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold tracking-[0.14em] text-[#8a2f24] uppercase">{kicker}</div>
          <h2 className="serif text-[22px] sm:text-[28px] leading-tight font-bold mt-1 [overflow-wrap:anywhere]">{title}</h2>
        </div>
        <button onClick={() => setOpen(!open)} className="no-print shrink-0 inline-flex items-center gap-1.5 border border-[var(--line)] bg-white rounded-md px-2.5 py-2 text-xs font-bold" aria-expanded={open}>
          {open ? <><ChevronUp size={15} /> Collapse</> : <><ChevronDown size={15} /> Expand</>}
        </button>
      </div>
      {open && <div className="px-4 sm:px-6 py-5 sm:py-6">{children}</div>}
    </section>
  );
}

export default function App() {
  const [active, setActive] = useState("cover");
  const shell: React.CSSProperties = { boxSizing: "border-box", paddingTop: "var(--safe-area-inset-top)" };
  return (
    <div data-safe-area-inset-root style={shell} className="min-h-screen bg-[var(--paper)] text-[var(--ink)] overflow-x-clip">
      {/* Dark header */}
      <header data-safe-area-sticky-top style={{ top: "var(--safe-area-inset-top)" }} className="sticky z-30 bg-[var(--dark)] text-white border-b border-black/30">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-md bg-[var(--accent)] flex items-center justify-center font-black serif text-xl shrink-0">A</div>
            <div className="min-w-0">
              <div className="text-[11px] tracking-[0.16em] font-bold text-white/60">ADVANCED MANUSCRIPT STUDIO · v2.0</div>
              <div className="text-sm sm:text-base font-bold leading-tight truncate">Assessment &amp; Architecture Blueprint</div>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 bg-[#fff3cd] text-[#5f4300] rounded-full px-3 py-1.5 text-[11px] font-extrabold"><AlertTriangle size={13} /> STATUS: AWAITING FINAL APPROVAL FOR PHASE 0</span>
            <span className="hidden md:inline-flex bg-white/10 rounded-full px-3 py-1.5 text-[11px] font-bold">NO MAJOR IMPLEMENTATION STARTED</span>
            <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="no-print inline-flex items-center gap-1.5 bg-white text-black rounded-md px-3 py-2 text-xs font-bold"><Printer size={14} /> Print / Save</button>
          </div>
        </div>
        <div className="bg-[#a12f23] text-white text-[12px] sm:text-[13px] font-bold px-4 sm:px-6 py-2 text-center">DO NOT BEGIN PHASE 0 MAJOR IMPLEMENTATION UNTIL OWNER GIVES FINAL APPROVAL — DECISIONS 1–3 LOCKED · PHASE 1–5 ONLY: ASSESSMENT, BLUEPRINT &amp; ROADMAP</div>
      </header>

      {/* LOCKED DECISIONS BANNER */}
      <div className="max-w-[1480px] mx-auto px-3 sm:px-5 pt-4 sm:pt-5">
        <div className="border-2 border-[#1d3a2f] bg-[#eef5ef] rounded-xl overflow-hidden">
          <div className="bg-[#1d3a2f] text-white px-4 sm:px-5 py-3 flex flex-wrap items-center gap-2">
            <Lock size={18} />
            <h2 className="serif text-lg sm:text-xl font-bold">Locked Decisions — owner decided</h2>
            <span className="ml-auto text-[11px] font-extrabold tracking-widest bg-white/15 rounded-full px-2.5 py-1">3 LOCKED · 1 OPEN · PHASE 0 NOT STARTED</span>
          </div>
          <div className="grid md:grid-cols-3 gap-3 p-4 sm:p-5">
            <div className="bg-white border border-[#b9cdc0] rounded-lg p-3.5">
              <div className="flex items-center gap-2"><span className="inline-flex items-center gap-1 bg-[#1d3a2f] text-white text-[11px] font-extrabold px-2 py-1 rounded"><Check size={12} /> LOCKED 1</span><strong className="text-sm">STACK: Electron</strong></div>
              <p className="text-[13px] leading-relaxed mt-2">Desktop-first. Chromium + Node.js. Direct local filesystem access. SQLite for the local project DB. Local file project folders. No browser-only dependency.</p>
            </div>
            <div className="bg-white border border-[#b9cdc0] rounded-lg p-3.5">
              <div className="flex items-center gap-2"><span className="inline-flex items-center gap-1 bg-[#1d3a2f] text-white text-[11px] font-extrabold px-2 py-1 rounded"><Check size={12} /> LOCKED 2</span><strong className="text-sm">SYNC: Local-only</strong></div>
              <p className="text-[13px] leading-relaxed mt-2">No cloud sync service in v1. Sync means local backups, external-drive backups, manual project archive export/import, and explicit file-copy handling. No silent cloud overwrite. Local-copy conflicts: user chooses which version wins.</p>
            </div>
            <div className="bg-white border border-[#b9cdc0] rounded-lg p-3.5">
              <div className="flex items-center gap-2"><span className="inline-flex items-center gap-1 bg-[#1d3a2f] text-white text-[11px] font-extrabold px-2 py-1 rounded"><Check size={12} /> LOCKED 3</span><strong className="text-sm">AI: Local-only</strong></div>
              <p className="text-[13px] leading-relaxed mt-2">No external AI calls. No manuscript text sent to external AI providers. Off by default, optional, local models only (e.g. local ONNX / local model runtime — to be confirmed in Phase 0). Suggestions stay separate until accepted. No training on manuscript content.</p>
            </div>
          </div>
          <div className="px-4 sm:px-5 pb-4 flex flex-wrap gap-x-5 gap-y-1 text-[12px] font-bold text-[#1d3a2f]">
            <span>OPEN: Decision 4 — Confirm DOCX as interchange format (awaiting owner confirmation)</span>
            <span>GATE: Do not begin Phase 0 major implementation until owner gives final approval.</span>
          </div>
        </div>
      </div>

      <div className="max-w-[1480px] mx-auto px-3 sm:px-5 py-4 sm:py-6 grid lg:grid-cols-[248px_minmax(0,1fr)] gap-5 items-start">
        {/* Left nav */}
        <aside className="no-print lg:sticky lg:top-[112px] bg-[var(--dark)] rounded-xl p-3 text-white">
          <div className="px-2 pt-1 pb-3">
            <div className="text-[11px] tracking-[0.14em] font-extrabold text-white/55">CONTENTS</div>
            <div className="text-sm font-bold mt-1">Blueprint for review</div>
          </div>
          <nav aria-label="Blueprint sections">
            {nav.map(([id, label]) => (
              <a key={id} href={`#${id}`} onClick={() => setActive(id)} className={`nav-link ${active === id ? "active" : ""}`}>{label}</a>
            ))}
          </nav>
          <div className="m-2 mt-4 rounded-lg bg-white/10 p-3 text-xs leading-relaxed">
            <strong>How to read this document</strong><br />
            Nothing below is marked built. Every capability is <strong>MISSING</strong> in this workspace. Proposals are for approval only.
          </div>
        </aside>

        <main className="min-w-0 space-y-5">
          {/* COVER */}
          <Section id="cover" kicker="Cover / Executive Summary" title="Assessment & Architecture Blueprint">
            <p className="text-[15px] sm:text-[17px] leading-relaxed text-[#3a3f44] max-w-[86ch]">This document is <strong>Phase 1–5 only</strong>: environment inspection, capability assessment, architecture blueprint, development roadmap, and owner review. It is <strong>not</strong> the manuscript studio app, and it does not present mockups as engineering.</p>
            <div className="grid md:grid-cols-3 gap-4 mt-5">
              <div className="border border-[var(--line)] rounded-lg p-4 bg-[var(--surface-2)]"><BookOpen className="text-[var(--accent)]" /><h3 className="font-bold mt-2">Mission</h3><p className="text-sm leading-relaxed mt-1">Support the complete lifecycle of a book — from idea to research, outlining, writing, editing, review, typesetting, publication, and preservation — without trapping the author’s work.</p></div>
              <div className="border border-[var(--line)] rounded-lg p-4"><Layers className="text-[var(--accent)]" /><h3 className="font-bold mt-2">Baseline finding</h3><p className="text-sm leading-relaxed mt-1"><strong>GREENFIELD.</strong> No existing repository, codebase, database, or build pipeline was found in this workspace. All 20 capabilities are <strong>MISSING</strong>.</p></div>
              <div className="border border-[var(--line)] rounded-lg p-4"><ShieldCheck className="text-[var(--accent)]" /><h3 className="font-bold mt-2">Core promise</h3><p className="text-sm leading-relaxed mt-1">Author ownership, offline-first, local-first, open formats, portability, no silent overwrites, transparent AI, and human approval.</p></div>
            </div>
            <div className="grid md:grid-cols-2 gap-5 mt-6">
              <div>
                <h3 className="font-bold">Who this must serve</h3>
                <ul className="mt-2 text-sm leading-relaxed list-disc pl-5 space-y-1">
                  <li>Fiction writers and novelists</li><li>Nonfiction authors</li><li>Researchers and academics</li><li>Biographers and historians</li><li>Religious and theological writers</li><li>Technical and professional authors</li><li>Publishers and editorial teams</li><li>Authors managing multiple books and series</li>
                </ul>
              </div>
              <div className="border border-[var(--line)] rounded-lg p-4 bg-[#fffdf6]">
                <h3 className="font-bold">What “done” would mean — later</h3>
                <p className="text-sm leading-relaxed mt-1">An author can start a book, organize its structure, import research, connect evidence to claims, write and edit chapters, reorganize safely, track revisions, recover deleted material, collaborate with editors, review quality, compile an ebook, produce a print-ready book, manage proof corrections, export the complete project, and preserve access independently of the platform.</p>
                <p className="text-xs text-[var(--muted)] mt-3">That outcome is <strong>not claimed here</strong>. This blueprint only defines how it could be built, in what order, and what must be approved first.</p>
              </div>
            </div>
          </Section>

          {/* PHASE 1 */}
          <Section id="phase1" kicker="Phase 1 — Environment & Repository Inspection" title="Baseline: greenfield">
            <div className="flex flex-wrap gap-2 items-center"><span className="status-pill"><span className="dot" /> BASELINE: GREENFIELD</span><span className="text-sm font-bold">No existing repository, codebase, database, or build pipeline was found in this workspace.</span></div>
            <p className="text-sm leading-relaxed mt-3 max-w-[88ch]">This is a finding about this workspace, not a claim about other systems. The assessment therefore starts from zero and must not carry over assumptions, files, test results, or evidence from unrelated projects.</p>
            <div className="overflow-x-auto border border-[var(--line)] rounded-lg mt-4">
              <table><thead><tr><th>Checked</th><th>Finding</th><th>Evidence in this workspace</th></tr></thead><tbody>
                {["Existing application structure","Programming languages","Frameworks","Database","Storage architecture","Current UI","Existing features","Existing tests","Dependencies","Security controls","Build and deployment process"].map(x => <tr key={x}><td><strong>{x}</strong></td><td><span className="status-pill"><span className="dot" /> NONE FOUND</span></td><td>Not present in this workspace.</td></tr>)}
              </tbody></table>
            </div>
            <div className="mt-6 border-2 border-[#1d3a2f] bg-[#eef5ef] rounded-lg p-4">
              <div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 bg-[#1d3a2f] text-white text-[11px] font-extrabold px-2 py-1 rounded"><Lock size={12} /> LOCKED — OWNER DECIDED</span><h3 className="font-bold">Baseline stack — Electron + local-only (locked)</h3></div>
              <ul className="mt-3 text-sm leading-relaxed list-disc pl-5 space-y-1.5">
                <li><strong>Desktop-first app — LOCKED:</strong> <strong>Electron</strong>. Chromium + Node.js. Direct local filesystem access. No browser-only dependency.</li>
                <li><strong>Local data:</strong> SQLite for the local project DB + plain file project folders.</li>
                <li><strong>Manuscript formats:</strong> Markdown / DOCX with JSON sidecars for metadata.</li>
                <li><strong>Storage — LOCKED local-only:</strong> Local file storage; no cloud required. Backups to local + external drives.</li>
                <li><strong>Sync — LOCKED local-only:</strong> No cloud sync service in v1. Manual project archive export/import and explicit file-copy handling. User chooses which local copy wins on conflict.</li>
                <li><strong>AI — LOCKED local-only:</strong> No external AI calls. Local models only (e.g. local ONNX / local model runtime, to be confirmed in Phase 0). Off by default.</li>
              </ul>
              <p className="text-xs text-[var(--muted)] mt-3">These locks do not authorize implementation. Phase 0 major work still requires final owner approval. See Decision Gate in Phase 5.</p>
            </div>
          </Section>

          {/* PHASE 2 */}
          <Section id="phase2" kicker="Phase 2 — Capability Assessment" title="All 20 capabilities: missing">
            <p className="text-sm leading-relaxed max-w-[88ch]">Every capability below is <strong>MISSING</strong> in this workspace. Complexity and risk are planning estimates, not measurements of existing code.</p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold"><span className="border rounded-full px-2.5 py-1">BUILT AND WORKING</span><span className="border rounded-full px-2.5 py-1">PARTIALLY IMPLEMENTED</span><span className="bg-[var(--accent-soft)] border border-[#d9bdb8] text-[#74231a] rounded-full px-2.5 py-1">MISSING — used here</span><span className="border rounded-full px-2.5 py-1">SIMULATED</span><span className="border rounded-full px-2.5 py-1">BLOCKED</span><span className="border rounded-full px-2.5 py-1">NOT AUTHORIZED</span><span className="border rounded-full px-2.5 py-1">REQUIRES EXTERNAL SERVICE</span></div>
            <div className="overflow-x-auto border border-[var(--line)] rounded-lg mt-4">
              <table><thead><tr><th>#</th><th>Capability</th><th>Status</th><th>Complexity</th><th>Key dependencies</th><th>Key risk</th></tr></thead><tbody>
                {capabilities.map(c => <tr key={c.n}><td className="font-mono font-bold">{c.n}</td><td><strong>{c.name}</strong></td><td><span className="status-pill"><span className="dot" /> MISSING</span></td><td>{c.complexity}</td><td>{c.deps}</td><td>{c.risk}</td></tr>)}
              </tbody></table>
            </div>
            <p className="text-sm bg-[var(--accent-soft)] border border-[#e2c6c0] rounded-lg p-3 mt-4"><strong>Note:</strong> Nothing is marked BUILT AND WORKING. No mockups are presented as engineering. Any future claim of “built” will require implementation evidence and tests.</p>
          </Section>

          {/* PHASE 3 */}
          <Section id="phase3" kicker="Phase 3 — Architecture Blueprint" title="Ten subsystems, one project boundary">
            <h3 className="font-bold text-lg">Subsystem map</h3>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-3">
              {subsystems.map(s => <article key={s.n} className="border border-[var(--line)] rounded-lg p-4 print-block"><div className="text-[11px] font-extrabold tracking-widest text-[var(--accent)]">SUBSYSTEM {s.n}</div><h4 className="font-bold mt-1">{s.title}</h4><p className="text-[13px] leading-relaxed text-[#4a5056] mt-1">{s.body}</p><div className="mt-3 text-[11px] font-bold text-[var(--muted)]">STATUS: NOT STARTED</div></article>)}
            </div>

            <h3 className="font-bold text-lg mt-7">Data model overview</h3>
            <p className="text-sm leading-relaxed mt-1">Hierarchy: <strong>Book &gt; Volume &gt; Part &gt; Chapter &gt; Section &gt; Scene &gt; Block</strong>. Supporting records: <strong>ResearchItem</strong>, <strong>Source / Citation</strong>, <strong>KnowledgeEntity</strong>, <strong>Comment / Change</strong>, <strong>Snapshot</strong>, <strong>Task / Approval</strong>. Each book keeps its own records; cross-book sharing is explicit only.</p>

            <h3 className="font-bold text-lg mt-6">File storage design — proposed project folder</h3>
            <div className="folder bg-[#14171a] text-[#e8e2d7] rounded-lg p-4 mt-2">{`/BookName/
  manuscript/
  research/
  references/
  media/
  exports/
  snapshots/
  project.json
  metadata.json`}</div>
            <p className="text-xs text-[var(--muted)] mt-2">All open formats. Project folders are the portable unit; SQLite supports local indexing and search, not a lock-in.</p>

            <div className="grid md:grid-cols-2 gap-4 mt-6">
              <div className="border border-[var(--line)] rounded-lg p-4"><h4 className="font-bold">Version control</h4><p className="text-sm leading-relaxed mt-1">Automatic + manual snapshots, named restore points, immutable approved milestones, chapter-level restore, side-by-side comparison, and conflict detection. Restore never silently overwrites approved content.</p></div>
              <div className="border border-[var(--line)] rounded-lg p-4"><h4 className="font-bold">Offline &amp; local-only sync <span className="text-[11px] font-extrabold text-[#1d3a2f]">· LOCKED</span></h4><p className="text-sm leading-relaxed mt-1">Local SQLite is the source of truth. No cloud sync service in v1. Sync means local backups, external-drive backups, manual archive export/import, and explicit file-copy handling. Conflicts between local copies are shown for the user to choose which version wins. Never silently overwrite.</p></div>
              <div className="border border-[var(--line)] rounded-lg p-4"><h4 className="font-bold">AI governance <span className="text-[11px] font-extrabold text-[#1d3a2f]">· LOCKED local-only</span></h4><p className="text-sm leading-relaxed mt-1">Off by default. No external AI calls; no manuscript text sent to external providers. Local models only (e.g. local ONNX / local model runtime, to be confirmed in Phase 0). No training on manuscript content. Every AI suggestion stays separate until accepted.</p></div>
              <div className="border border-[var(--line)] rounded-lg p-4"><h4 className="font-bold">Publishing engine</h4><p className="text-sm leading-relaxed mt-1">Single source → DOCX, RTF, PDF, EPUB, HTML, TXT, Markdown, print-ready PDF. Presets include Shunn-style manuscript and print/ebook layouts. Validate EPUB navigation, links, fonts, images, and metadata.</p></div>
            </div>
            <div className="border border-[var(--line)] rounded-lg p-4 mt-4 bg-[var(--surface-2)]"><h4 className="font-bold">Security &amp; permissions model</h4><p className="text-sm leading-relaxed mt-1">Project isolation by default. Role-based access. Per-chapter permissions. Controlled, selected-section sharing. Extension permissions scoped per project — no extension gets every project by default.</p></div>
          </Section>

          {/* PHASE 4 */}
          <Section id="phase4" kicker="Phase 4 — Development Roadmap" title="Phased sequence — approval required between phases">
            <div className="overflow-x-auto border border-[var(--line)] rounded-lg">
              <table className="roadmap-table min-w-[1500px]"><thead><tr><th>Phase</th><th>Objective</th><th>Scope</th><th>Deliverables</th><th>Acceptance</th><th>Tests</th><th>Risks</th><th>Approval needed</th></tr></thead><tbody>
                {roadmap.map(r => <tr key={r.phase}><td><strong>{r.phase}</strong></td><td>{r.objective}</td><td>{r.scope}</td><td>{r.deliverables}</td><td>{r.acceptance}</td><td className="font-bold whitespace-nowrap">{r.tests}</td><td>{r.risks}</td><td>{r.approval}</td></tr>)}
              </tbody></table>
            </div>
            <p className="text-sm mt-3 text-[var(--muted)]">Workflow states for later phases: IDEA → OUTLINE → DRAFT → REVISION → EDITORIAL REVIEW → AUTHOR APPROVAL → FINAL MANUSCRIPT → PRODUCTION → PUBLICATION. No stage advances automatically without required approval.</p>
          </Section>

          {/* TESTS */}
          <Section id="tests" kicker="Acceptance Tests Map" title="Tests 1–18, mapped to roadmap phases">
            <div className="grid md:grid-cols-2 gap-3">
              {tests.map(([n, title, body, phase]) => <div key={n} className="border border-[var(--line)] rounded-lg p-3.5 flex gap-3"><div className="w-9 h-9 shrink-0 rounded-full bg-[var(--dark)] text-white flex items-center justify-center font-bold text-sm">{n}</div><div className="min-w-0"><div className="flex flex-wrap gap-2 items-center"><strong className="text-sm">{title}</strong><span className="text-[11px] font-bold bg-[var(--surface-2)] border border-[var(--line)] rounded-full px-2 py-0.5">{phase}</span></div><p className="text-[13px] leading-relaxed text-[#4a5056] mt-1">{body}</p></div></div>)}
            </div>
          </Section>

          {/* PRINCIPLES */}
          <Section id="principles" kicker="Governance" title="12 core principles & governance rules">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {["1 · Author ownership","2 · Offline-first","3 · Local-first storage","4 · Open formats","5 · Portability","6 · Version protection — no silent overwrites","7 · Transparent AI","8 · Human approval","9 · Project isolation","10 · Performance on large manuscripts","11 · Fair pricing","12 · Long-term preservation"].map(p => <div key={p} className="border border-[var(--line)] rounded-lg p-3 text-sm font-semibold">{p}</div>)}
            </div>
            <div className="mt-5 border border-[var(--line)] rounded-lg p-4 bg-[#fffdf6]">
              <h3 className="font-bold flex items-center gap-2"><FileText size={18} className="text-[var(--accent)]" /> Governance rules</h3>
              <ul className="text-sm leading-relaxed list-disc pl-5 mt-2 space-y-1.5">
                <li>No placeholder, mockup, or simulated control is presented as completed engineering.</li>
                <li>Every feature needs implementation evidence + tests before it is claimed as built.</li>
                <li>No paid API, subscription, or external service without explicit owner approval.</li>
                <li>Strict project separation: do not mix files, test results, reports, or evidence across books.</li>
                <li>Important operations require appropriate authorization; AI never publishes, rewrites, or approves important changes without it.</li>
              </ul>
            </div>
          </Section>

          {/* REVIEW */}
          <Section id="review" kicker="Phase 5 — Owner Review & Decision Gate" title="Owner review & decision gate">
            <div className="bg-[#a12f23] text-white rounded-lg p-4 sm:p-5"><h3 className="serif text-xl sm:text-2xl font-bold">DO NOT BEGIN PHASE 0 MAJOR IMPLEMENTATION UNTIL OWNER GIVES FINAL APPROVAL.</h3><p className="text-sm leading-relaxed mt-1 text-white/90">Decisions 1–3 below are LOCKED. Decision 4 remains OPEN. This gate is a review decision, not a build instruction. Nothing here is built.</p></div>

            <h3 className="font-bold mt-6 flex items-center gap-2"><Lock size={18} className="text-[#1d3a2f]" /> Locked decisions — owner decided</h3>
            <div className="grid sm:grid-cols-3 gap-3 mt-3">
              <div className="border-2 border-[#1d3a2f] bg-[#eef5ef] rounded-lg p-3.5">
                <div className="flex items-center gap-2"><input type="checkbox" checked disabled className="check" /><span className="inline-flex items-center gap-1 bg-[#1d3a2f] text-white text-[11px] font-extrabold px-2 py-0.5 rounded"><Check size={12} /> LOCKED</span></div>
                <div className="font-bold text-sm mt-2">1 · STACK: Electron</div>
                <p className="text-[13px] leading-relaxed mt-1">Desktop-first. Chromium + Node.js. Direct local filesystem access. SQLite for local project DB. Local file project folders. No browser-only dependency.</p>
              </div>
              <div className="border-2 border-[#1d3a2f] bg-[#eef5ef] rounded-lg p-3.5">
                <div className="flex items-center gap-2"><input type="checkbox" checked disabled className="check" /><span className="inline-flex items-center gap-1 bg-[#1d3a2f] text-white text-[11px] font-extrabold px-2 py-0.5 rounded"><Check size={12} /> LOCKED</span></div>
                <div className="font-bold text-sm mt-2">2 · SYNC: Local-only</div>
                <p className="text-[13px] leading-relaxed mt-1">No cloud sync service in v1. Local backups, external-drive backups, manual archive export/import, explicit file-copy handling. No silent cloud overwrite. User chooses which local copy wins.</p>
              </div>
              <div className="border-2 border-[#1d3a2f] bg-[#eef5ef] rounded-lg p-3.5">
                <div className="flex items-center gap-2"><input type="checkbox" checked disabled className="check" /><span className="inline-flex items-center gap-1 bg-[#1d3a2f] text-white text-[11px] font-extrabold px-2 py-0.5 rounded"><Check size={12} /> LOCKED</span></div>
                <div className="font-bold text-sm mt-2">3 · AI: Local-only</div>
                <p className="text-[13px] leading-relaxed mt-1">No external AI calls. No manuscript text sent externally. Off by default, optional, local models only (e.g. local ONNX / local model runtime, to be confirmed in Phase 0). Suggestions stay separate until accepted. No training on manuscript content.</p>
              </div>
            </div>

            <div className="border-2 border-dashed border-[#b9a25e] bg-[#fffdf2] rounded-lg p-4 mt-4">
              <div className="flex flex-wrap items-center gap-2"><span className="bg-[#8a5a00] text-white text-[11px] font-extrabold px-2 py-1 rounded">OPEN — AWAITING OWNER CONFIRMATION</span><h4 className="font-bold">4 · Confirm DOCX as interchange format</h4></div>
              <p className="text-sm leading-relaxed mt-2">Confirm DOCX round-trip as the external-editor path. Not locked. No implementation proceeds on this point until the owner confirms.</p>
            </div>

            <h3 className="font-bold mt-6">What These Locks Change</h3>
            <div className="grid sm:grid-cols-3 gap-3 mt-3">
              <div className="border border-[var(--line)] rounded-lg p-3.5 bg-white"><div className="font-bold text-sm">Electron gives full local file control</div><p className="text-[13px] leading-relaxed mt-1">Direct filesystem access, SQLite, and project folders on the author’s machine — no browser-only dependency.</p></div>
              <div className="border border-[var(--line)] rounded-lg p-3.5 bg-white"><div className="font-bold text-sm">Local-only sync keeps ownership simplest</div><p className="text-[13px] leading-relaxed mt-1">Ownership and privacy stay simplest: no cloud service holds the manuscript. Backups and archives are explicit, user-controlled copies.</p></div>
              <div className="border border-[var(--line)] rounded-lg p-3.5 bg-white"><div className="font-bold text-sm">Local-only AI removes external data exposure</div><p className="text-[13px] leading-relaxed mt-1">No manuscript text leaves the device. Trade-off: AI features depend on device capability and local model quality.</p></div>
            </div>

            <h3 className="font-bold mt-6 flex items-center gap-2"><CheckSquare size={18} className="text-[var(--accent)]" /> Remaining review checklist — visual only, not started</h3>
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              {["Architecture — 10 subsystems and boundaries (with locked local-only updates)","Local folder default location","Pricing model — free vs paid boundaries","Roadmap sequence — Phase 0 → Phase 5","Final approval to proceed to Phase 0"].map(item => <label key={item} className="flex gap-2.5 border border-[var(--line)] rounded-lg p-3 text-sm leading-snug cursor-pointer bg-white"><input type="checkbox" className="check" /><span>{item}</span></label>)}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#cover" className="inline-flex items-center gap-2 bg-[var(--dark)] text-white rounded-md px-4 py-2.5 text-sm font-bold">Back to summary <ArrowRight size={15} /></a>
              <span className="inline-flex items-center text-sm font-bold text-[#74231a]">Current status: Awaiting final approval for Phase 0 · Decisions 1–3 locked · Decision 4 open · All work: Not started</span>
            </div>
          </Section>

          <footer className="text-center text-xs text-[var(--muted)] py-3">ADVANCED MANUSCRIPT STUDIO v2.0 · Assessment &amp; Architecture Blueprint · Phase 1–5 only · No major implementation started.</footer>
        </main>
      </div>
    </div>
  );
}
