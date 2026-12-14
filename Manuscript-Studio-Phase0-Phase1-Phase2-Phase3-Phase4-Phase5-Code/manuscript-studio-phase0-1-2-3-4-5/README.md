# Advanced Manuscript Studio v2.0 — Phase 0 + 1 + 2 + 3 + 4 + 5 Code — COMPLETE

Locked: Electron, Local-only Sync, Local-only AI, DOCX confirmed.

## What's in this ZIP
- `package.json` — Electron manifest
- `main.js` — Electron main (local folders, archive, local-only AI stub)
- `preload.js` — Safe bridge
- `renderer/index.html` — Full Phase 0+1+2+3+4+5 app, runs offline in browser or Electron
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
Editorial stages Developmental->Line->Copyedit->Proof->Final, Tracked Changes (accept/reject), Threaded Comments (resolve/reply), DOCX Round-Trip, Reviewer Sharing, Editorial Dashboard.

## Phase 4 — DONE
Publishing Hub, Book Configuration + ISBN-13 validation, EPUB export (real .epub ZIP with OPF/NCX/XHTML), Print-ready PDF via Download Print HTML (trim sizes, margins, gutter, font, line spacing, headers/footers, page breaks), Metadata + ONIX-like JSON, Physical Proof Corrections with rounds, Publishing Checklist with Ready % from real data.

## Phase 5 — DONE
Preservation Dashboard, Backup Verification (7 real checks + report), Verified Backups with checksum, Complete Archival Export (everything + manifest + README), Restore from Archive as new project, Extension Framework (6 built-ins + custom, per-project permissions, real outputs), Privacy & AI Governance (local-only, OFF by default, external locked OFF, audit log, export/delete), Preservation Checklist with score.

## Privacy
Local-only. No manuscript sent to external AI or cloud. External AI is locked OFF by design in v1.
