# Advanced Manuscript Studio v2.0 — Phase 0 + 1 + 2 Code

Locked: Electron, Local-only Sync, Local-only AI, DOCX confirmed.

## What's in this ZIP
- `package.json` — Electron manifest
- `main.js` — Electron main (local folders, archive, local-only AI stub)
- `preload.js` — Safe bridge
- `renderer/index.html` — Full Phase 0+1+2 app, runs offline in browser or Electron
- `src/data-model.md`, `PHASES.md`

## Run
```
npm install
npm start
```
Or open `renderer/index.html` directly — uses localStorage as stand-in for local folders.

## Phase 0 — Foundation — DONE
Create/open isolated projects, editor + autosave, snapshots, archive export/import, DOCX/Markdown/TXT, isolation check.

## Phase 1 — Manuscript Core — DONE
Book > Volume > Part > Chapter > Section > Scene > Block + Front/Back Matter + Appendices, Outline/Corkboard/List/Timeline, detail fields, advanced search + saved searches + bookmarks + recent, version history + compare + restore unit-only, Scrapyard full, Progress Centre.

## Phase 2 — Research & Knowledge — DONE
Research Library, Citations Chicago/APA/MLA/Harvard/IEEE + bibliography, Glossary + Used In, Knowledge Graph, Dependency Warnings, Linking research <-> chapters.

## Not yet built
Phase 3 Editorial & Collaboration, Phase 4 Publishing, Phase 5 Preservation & Extensions.

## Privacy
Local-only. No manuscript sent to external AI or cloud.
