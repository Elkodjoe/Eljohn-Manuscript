# Data model
Book > Volume > Part > Chapter > Section > Scene > Block
Project: { id, title, author, type, units[], research[], glossary[], reviewers[], snapshots[], scrapyard[], activity[], publishing{}, proofCorrections[], proofRounds[] }
Unit: { id, type, title, synopsis, content, status, stage, stageNotes, stageHistory[], pov, characters, location, plot, timeline, purpose, keywords, target, notes, comments[], changes[], history[], linkedResearch[] }
Change: { id, author, date, original, replacement, status: pending/accepted/rejected }
Comment: { id, author, date, text, anchor, status: open/resolved, replies[] }
Reviewer: { id, name, email, role, permission, assignedUnits[], dueDate }
Research: { id, title, authors, type, year, publisher, url, tags, notes, linkedUnits[] }
Glossary: { id, term, definition, category, related }
Publishing: { subtitle, contributors, language, publisher, pubDate, isbn, copyright, description, keywords, bisac, coverNote, series, volume, trimSize, marginTop, marginBottom, marginInside, marginOutside, gutter, font, fontSize, lineSpacing, header, footer, format }
ProofCorrection: { id, round, page, location, chapterId, issue, severity, status, reportedBy, date, fixNote }
Isolation: each project separate units/research/glossary/reviewers/snapshots/scrapyard/publishing/proofCorrections.
