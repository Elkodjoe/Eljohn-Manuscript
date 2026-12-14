# Eljohn Manuscript

> Professional-grade book writing, research, editing, publishing and preservation platform.
> **Local-only. Offline-first. Author owns everything. No cloud sync. No external AI calls.**

## Screenshots

| Dashboard | Editor |
|---|---|
| ![Dashboard](docs/images/dashboard.png) | ![Editor](docs/images/editor.png) |

| Writing Tracker | |
|---|---|
| ![Tracker](docs/images/tracker.png) | |

## What It Does

- **Projects & Chapters** — create, rename, reorder, delete; per-project SQLite database
- **Word-style editor** — undo/redo history, cut/copy/paste, find & replace with match count, formatting toolbar, font size, spellcheck, live word count
- **Writing Tracker** — words today, streak, daily goal, 7-day chart, project progress
- **Research & Glossary** — notes with tags, term highlighting, saved searches
- **Comments & Tracked Changes** — suggest edits, accept/reject, proof corrections
- **Publishing** — whole-book DOCX, per-chapter DOCX, Markdown, PDF export
- **Preservation** — ZIP backup/restore, auto-backup on close (last 20), named snapshots
- **Auto-update** — checks GitHub Releases; prompts to restart when an update is downloaded
- **Local AI (optional)** — Ollama on localhost only, OFF by default

---

Build this as fast as possible. Do not over-engineer. Do not ask clarifying questions. Follow this README exactly. Ship a working app first, then polish.

---

## 1. What To Build

**Name:** Eljohn Manuscript
**Tagline:** Write, research, edit, publish, preserve — all on your own machine.
**Platform:** Desktop app + local web fallback.
**Stack (LOCKED — do not change):**

- **Electron** (desktop shell) + **React + TypeScript + Vite** (UI)
- **SQLite** via `better-sqlite3` (local database, single file: `eljohn-manuscript.db`)
- **Local file storage:** `~/EljohnManuscript/` for projects, backups, exports
- **DOCX:** `docx` library for export/import. DOCX is the interchange format.
- **Markdown:** internal editor format. Store chapters as Markdown.
- **PDF:** `pdf-lib` for export only. No print-button hacks.
- **Local AI ONLY:** No OpenAI / Anthropic / cloud API. Use local rules + optional local model hook (Ollama-compatible, OFF by default). If no local model exists, AI features show “Local AI not connected” — never call the internet.

**Do NOT build:** cloud sync, accounts, login, subscriptions, multi-user, collaboration, analytics, telemetry.

---

## 2. Non-Negotiable Rules (DO NOT BREAK)

1. **Local-only sync:** All data stays on device. No server, no Firebase, no Supabase.
2. **Local-only AI:** AI is OFF by default. Suggestions are separate until accepted. Human approval required for every AI change. No external AI calls, ever.
3. **Author ownership:** Export everything anytime: Project JSON + DOCX + Markdown + PDF. No lock-in.
4. **Offline-first:** App must work fully with no internet.
5. **Project isolation:** One project = one folder + one SQLite DB. Projects never mix.
6. **Version protection:** Every save creates a version. Never overwrite without keeping prior version. Undo must work.
7. **Open formats:** Markdown + DOCX + JSON. No proprietary binary format as primary storage.
8. **Performance:** Open in < 2s. Editor handles 200k words without lag. Use virtualized lists.
9. **Preservation:** One-click full backup = ZIP with DB + files + exports. Restore from ZIP.

If a feature conflicts with these rules, drop the feature.

---

## 3. Folder Structure (Create Exactly This)

```
eljohn-manuscript/
├── README.md
├── package.json
├── electron/
│   ├── main.ts
│   ├── preload.ts
│   └── ipc.ts
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── components/
│   │   ├── Sidebar.tsx
│   │   ├── Editor.tsx
│   │   ├── ChapterList.tsx
│   │   ├── ResearchPanel.tsx
│   │   ├── GlossaryPanel.tsx
│   │   ├── CommentsPanel.tsx
│   │   ├── TrackChanges.tsx
│   │   ├── PublishingPanel.tsx
│   │   └── Dashboard.tsx
│   ├── lib/
│   │   ├── db.ts
│   │   ├── projects.ts
│   │   ├── chapters.ts
│   │   ├── versions.ts
│   │   ├── exportDocx.ts
│   │   ├── exportPdf.ts
│   │   ├── exportMarkdown.ts
│   │   ├── backup.ts
│   │   ├── search.ts
│   │   └── localAi.ts
│   ├── types.ts
│   └── styles.css
├── data/
│   └── .gitkeep
└── dist/
```

---

## 4. Data Model (SQLite — Create These Tables)

```sql
projects(id TEXT PRIMARY KEY, title TEXT, author TEXT, subtitle TEXT,
  created_at TEXT, updated_at TEXT, current_stage TEXT, word_goal INTEGER);

chapters(id TEXT PRIMARY KEY, project_id TEXT, title TEXT, order_index INTEGER,
  content_md TEXT, word_count INTEGER, status TEXT, created_at TEXT, updated_at TEXT);

versions(id TEXT PRIMARY KEY, chapter_id TEXT, content_md TEXT,
  created_at TEXT, label TEXT);

research(id TEXT PRIMARY KEY, project_id TEXT, title TEXT, content TEXT,
  source TEXT, tags TEXT, created_at TEXT);

glossary(id TEXT PRIMARY KEY, project_id TEXT, term TEXT, definition TEXT);

comments(id TEXT PRIMARY KEY, chapter_id TEXT, text TEXT, anchor_text TEXT,
  resolved INTEGER, created_at TEXT);

tracked_changes(id TEXT PRIMARY KEY, chapter_id TEXT, old_text TEXT,
  new_text TEXT, status TEXT, created_at TEXT);

publishing(id TEXT PRIMARY KEY, project_id TEXT, format TEXT, status TEXT,
  notes TEXT, updated_at TEXT);

activity(id TEXT PRIMARY KEY, project_id TEXT, action TEXT, created_at TEXT);
```

**Statuses:**
- Chapter: `draft | in-review | revised | final`
- Project stage: `planning | drafting | editing | proofing | publishing | done`

---

## 5. Screens (Build In This Order — Stop After Each Works)

### Phase 0 — Foundation (BUILD FIRST)
- [ ] App shell: Sidebar + Main area + Top bar
- [ ] Create / Open / Delete Project
- [ ] Project Dashboard: word count, chapter count, progress, recent activity
- [ ] Chapter List: add / rename / reorder / delete chapter
- [ ] Editor: Markdown editor, word count live, autosave every 3s + on blur
- [ ] Search: full-text search across chapters + research
- [ ] Backup: Export ZIP + Restore ZIP

**Acceptance for Phase 0:** Create project → add 3 chapters → type → close app → reopen → content still there → export ZIP works.

### Phase 1 — Writing
- [ ] Chapter status + word goal progress bar
- [ ] Versions: list versions, restore version, compare (simple diff)
- [ ] Autosave indicator: Saved / Saving
- [ ] Focus mode: hide sidebar

### Phase 2 — Research & Reference
- [ ] Research panel: add note, tag, search, link to chapter
- [ ] Glossary: add term, autocomplete in editor (highlight term)
- [ ] Saved Searches

### Phase 3 — Editing & Review
- [ ] Comments: add comment on selected text, resolve
- [ ] Tracked Changes: suggest edit, accept / reject
- [ ] Proof corrections list

### Phase 4 — Publishing
- [ ] Export: Single DOCX (whole book), DOCX per chapter, Markdown, PDF
- [ ] Publishing checklist: cover, title, chapters complete, proofed
- [ ] Manuscript metadata: title, author, ISBN field, copyright

### Phase 5 — Preservation
- [ ] Auto-backup on close (keep last 20)
- [ ] Snapshots: named snapshot of whole project
- [ ] Export Project JSON (full dump)

**Build order is mandatory:** Phase 0 → 1 → 2 → 3 → 4 → 5. Do not jump ahead.

---

## 6. Editor Spec (Do Not Complicate)

- Plain Markdown textarea + live preview toggle. No WYSIWYG, no block editor.
- Toolbar: **Bold, Italic, Heading 1/2/3, Quote, List, Link**
- Keyboard: `Ctrl/Cmd+S` = save version, `Ctrl/Cmd+B` = bold, `Ctrl/Cmd+K` = link
- Word count: total words in chapter + total in project, updated live
- Autosave: debounce 3s, show “Saved • 12:03”
- Large docs: use `textarea` + virtual preview. Do NOT render full DOM for 200k words.

---

## 7. Export Spec (Must Work)

| Export | Format | Rule |
|---|---|---|
| Whole book | `.docx` | Title page + TOC + chapters in order, Heading 1 = chapter title |
| Per chapter | `.docx` | Single chapter, same styles |
| Whole book | `.md` | Concatenated Markdown with `# Title` |
| Whole book | `.pdf` | Title page + chapters, Georgia 12pt, 1.4 line-height |
| Backup | `.zip` | DB + `~/EljohnManuscript/<project>/` + all exports |

DOCX styles: Title 22pt bold centered, Heading 1 18pt bold, Heading 2 14pt bold, Normal Georgia 12pt, 1.4 spacing.

---

## 8. Local AI Spec (OFF By Default)

File: `src/lib/localAi.ts`

- `isEnabled()` → false unless user toggles ON in Settings
- `suggestImprovements(text)` → returns array of suggestions, NEVER auto-applies
- If Ollama not running → return `[]` + message “Local AI not connected”
- UI: Suggestions appear in right panel, each with **Accept / Dismiss**
- Never send text to any URL. No `fetch('https://...')` for AI. Grep for `https://api.openai` — must be zero results.

---

## 9. Commands (Coding Tool Must Run These)

```bash
# 1. Scaffold
npm create vite@latest eljohn-manuscript -- --template react-ts
cd eljohn-manuscript
npm install

# 2. Install locked deps
npm install electron better-sqlite3 docx pdf-lib
npm install -D electron-builder typescript @types/better-sqlite3

# 3. Dev
npm run dev

# 4. Build desktop
npm run build
npx electron-builder --win --mac --linux
```

`package.json` scripts (create exactly):
```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "electron": "electron .",
    "dist": "npm run build && electron-builder"
  }
}
```

---

## 10. Definition of Done (Coding Tool Must Self-Check)

Before saying “done”, verify ALL:

- [ ] `npm run dev` starts, no errors
- [ ] Create project → add chapter → type → reload → text persists
- [ ] Word count updates
- [ ] Search finds text in chapter
- [ ] Export DOCX opens in Word / Google Docs
- [ ] Export ZIP → delete project → restore ZIP → project returns
- [ ] No network calls on startup (check DevTools Network = 0)
- [ ] AI toggle OFF by default, no external calls
- [ ] App opens < 2s on local machine

If any check fails, fix it. Do not say “done” with a failing check.

---

## 11. What NOT To Do

- Do NOT add login, signup, cloud, Firebase, Supabase, Stripe, or analytics.
- Do NOT add AI chat that auto-edits text.
- Do NOT add collaboration, comments by other users, or sharing links.
- Do NOT add a print button that relies on browser print. Use Export → PDF/DOCX.
- Do NOT use browser `localStorage` as primary storage. Use SQLite + files.
- Do NOT invent new stack. Use the locked stack in Section 1.

---

## 12. First Prompt For Coding Tool (Copy-Paste)

> Build Eljohn Manuscript exactly per README.md in this repo. Start with Phase 0 Foundation only. Use Electron + React + TypeScript + Vite + SQLite (better-sqlite3). Local-only, offline-first, no cloud, no external AI. Create folder structure, data model, App shell, project CRUD, chapter CRUD, Markdown editor with autosave, search, and ZIP backup/restore. Run `npm run dev` and fix all errors. Do not proceed to Phase 1 until Phase 0 acceptance passes. Show me the working app + file list when done.

---

**Owner:** Emmanuel Kodjoe
**Project:** Eljohn Manuscript
**License:** Private — author owns all code and content.
**Original language and structure required for all sample content. No copied passages.**
