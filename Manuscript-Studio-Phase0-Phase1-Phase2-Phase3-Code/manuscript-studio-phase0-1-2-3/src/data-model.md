# Data model
Book > Volume > Part > Chapter > Section > Scene > Block
Project: { id, title, author, type, units[], research[], glossary[], reviewers[], snapshots[], scrapyard[], activity[] }
Unit: { id, type, title, synopsis, content, status, stage, stageNotes, stageHistory[], pov, characters, location, plot, timeline, purpose, keywords, target, notes, comments[], changes[], history[], linkedResearch[] }
Change: { id, author, date, original, replacement, status: pending/accepted/rejected }
Comment: { id, author, date, text, anchor, status: open/resolved, replies[] }
Reviewer: { id, name, email, role, permission, assignedUnits[], dueDate }
Research: { id, title, authors, type, year, publisher, url, tags, notes, linkedUnits[] }
Glossary: { id, term, definition, category, related }
Isolation: each project separate units/research/glossary/reviewers/snapshots/scrapyard.
