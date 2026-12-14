# Data model
Book > Volume > Part > Chapter > Section > Scene > Block
Project: { id, title, author, type, template, units[], research[], glossary[], snapshots[], scrapyard[], savedSearches[] }
Unit: { id, type, title, synopsis, content, status, pov, characters, location, plot, timeline, purpose, continuity, keywords, target, notes, comments, history[], linkedResearch[] }
Research: { id, title, authors, type, year, publisher, url, tags, notes, linkedUnits[] }
Glossary: { id, term, definition, category, related[] }
Isolation: each project has separate units, research, glossary, snapshots, scrapyard.
