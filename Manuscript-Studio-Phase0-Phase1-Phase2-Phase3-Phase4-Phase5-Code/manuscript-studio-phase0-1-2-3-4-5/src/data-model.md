# Data model
Book > Volume > Part > Chapter > Section > Scene > Block
Project: { id, title, author, type, units[], research[], glossary[], reviewers[], snapshots[], scrapyard[], activity[], publishing{}, proofCorrections[], proofRounds[], backups[], extensions[], governance{}, lastVerified, verification{} }
Unit: { id, type, title, synopsis, content, status, stage, stageNotes, stageHistory[], pov, characters, location, plot, timeline, purpose, keywords, target, notes, comments[], changes[], history[], linkedResearch[] }
Change: { id, author, date, original, replacement, status: pending/accepted/rejected }
Comment: { id, author, date, text, anchor, status: open/resolved, replies[] }
Reviewer: { id, name, email, role, permission, assignedUnits[], dueDate }
Research: { id, title, authors, type, year, publisher, url, tags, notes, linkedUnits[] }
Glossary: { id, term, definition, category, related }
Publishing: { subtitle, contributors, language, publisher, pubDate, isbn, copyright, description, keywords, bisac, coverNote, series, volume, trimSize, marginTop, marginBottom, marginInside, marginOutside, gutter, font, fontSize, lineSpacing, header, footer, format }
ProofCorrection: { id, round, page, location, chapterId, issue, severity, status, reportedBy, date, fixNote }
Backup: { id, date, size, checksum, verified, verification, data }
Extension: { id, name, description, permission, enabled, builtin }
Governance: { aiEnabled, allowExternal:false, retention, externalCalls:0, audit[] }
Isolation: each project separate [STRIPPED 81 bytes].
