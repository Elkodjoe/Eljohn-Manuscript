# Advanced Manuscript Studio v2.0 — Phase 0 + 1 + 2 + 3 Code

Locked: Electron, Local-only Sync, Local-only AI, DOCX confirmed.

## What's in this ZIP
- `package.json` — Electron manifest
- `main.js` — Electron main (local folders, archive, local-only AI stub)
- `preload.js` — Safe bridge
- `renderer/index.html` — Full Phase 0+1+2+3 app, runs offline in browser or Electron
- `src/data-model.md`, `PHASES.md`

## Run
```
npm install
npm start
```
Or open `renderer/index.html` directly — uses localStorage as stand-in for local folders.

## Phase 0 — DONE
Create/open isolated projects, editor + autosave, snapshots, archive, DOCX/MD/TXT, isolation check.

## Phase 1 — DONE
Full structure, 4 views, detail, search + saved + bookmarks + recent, history + compare + restore unit, Scrapyard, Progress.

## Phase 2 — DONE
Research Library, Citations Chicago/APA/MLA/Harvard/IEEE + bibliography, Glossary + Used In, Knowledge Graph, Dependency Warnings, Linking.

## Phase 3 — DONE
Editorial stages Developmental->Line->Copyedit->Proof->Final, Tracked Changes (accept/reject), Threaded Comments (resolve/reply), DOCX Round-Trip (export with changes/comments appendix, import with side-by-side conflict review), Reviewer Sharing (roles, permissions, packages, activity log), Editorial Dashboard.

## Not yet built
Phase 4 Publishing (EPUB/print PDF), Phase 5 Preservation & Extensions.

## Privacy
Local-only. No manuscript sent to external AI or cloud.
