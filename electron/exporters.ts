import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, TableOfContents, PageBreak } from 'docx'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import AdmZip from 'adm-zip'
import fs from 'fs'
import path from 'path'
import { openProjectDb, projectDir, getProject, BACKUPS_DIR, ensureDirs, nowIso, slugify } from './db'

// ---------- shared ----------

function getBook(pid: string) {
  const { project, chapters } = getProject(pid)
  return { project, chapters }
}

// ---------- Markdown helpers ----------

export function bookToMarkdown(project: any, chapters: any[]): string {
  const parts: string[] = [`# ${project.title}`, '']
  if (project.subtitle) parts.push(`*${project.subtitle}*`, '')
  if (project.author) parts.push(`by ${project.author}`, '')
  for (const c of chapters) {
    parts.push('', `# ${c.title}`, '', c.content_md || '', '')
  }
  return parts.join('\n')
}

// ---------- DOCX ----------

const LINE_14 = 336 // 1.4 * 240 twips

function bodyParagraph(text: string): Paragraph {
  return new Paragraph({
    spacing: { line: LINE_14 },
    children: [new TextRun({ text, font: 'Georgia', size: 24 })], // 12pt
  })
}

function contentToParagraphs(md: string): Paragraph[] {
  const out: Paragraph[] = []
  const lines = (md || '').split(/\r?\n/)
  let para: string[] = []
  const flush = () => {
    if (para.length) { out.push(bodyParagraph(para.join(' '))); para = [] }
  }
  for (const raw of lines) {
    const line = raw.trimEnd()
    if (!line.trim()) { flush(); continue }
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      flush()
      const level = h[1].length === 1 ? HeadingLevel.HEADING_1 : h[1].length === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3
      out.push(new Paragraph({ heading: level, spacing: { line: LINE_14 }, children: [new TextRun({ text: h[2], font: 'Georgia' })] }))
      continue
    }
    if (/^>\s?/.test(line)) {
      flush()
      out.push(new Paragraph({
        spacing: { line: LINE_14 }, indent: { left: 480 },
        children: [new TextRun({ text: line.replace(/^>\s?/, ''), font: 'Georgia', size: 24, italics: true })],
      }))
      continue
    }
    if (/^[-*]\s+/.test(line)) {
      flush()
      out.push(new Paragraph({
        spacing: { line: LINE_14 }, bullet: { level: 0 },
        children: [new TextRun({ text: line.replace(/^[-*]\s+/, ''), font: 'Georgia', size: 24 })],
      }))
      continue
    }
    para.push(stripInlineMd(line))
  }
  flush()
  return out
}

function stripInlineMd(s: string): string {
  return s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/~~(.+?)~~/g, '$1').replace(/`(.+?)`/g, '$1').replace(/<u>(.+?)<\/u>/g, '$1').replace(/<div align="(left|center|right)">\n?([\s\S]*?)\n?<\/div>/g, '$2').replace(/\[(.+?)\]\(.+?\)/g, '$1')
}

function titlePage(project: any): Paragraph[] {
  const p: Paragraph[] = []
  p.push(new Paragraph({ spacing: { before: 2400 } , children: [] }))
  p.push(new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { line: LINE_14 },
    children: [new TextRun({ text: project.title, font: 'Georgia', size: 44, bold: true })], // 22pt
  }))
  if (project.subtitle) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { line: LINE_14 },
      children: [new TextRun({ text: project.subtitle, font: 'Georgia', size: 28, italics: true })],
    }))
  }
  if (project.author) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 1200, line: LINE_14 },
      children: [new TextRun({ text: project.author, font: 'Georgia', size: 28 })],
    }))
  }
  if (project.isbn) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 600, line: LINE_14 },
      children: [new TextRun({ text: 'ISBN ' + project.isbn, font: 'Georgia', size: 22 })],
    }))
  }
  if (project.copyright) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 200, line: LINE_14 },
      children: [new TextRun({ text: project.copyright, font: 'Georgia', size: 22 })],
    }))
  }
  return p
}

export async function buildDocx(pid: string, chapterId: string | null): Promise<Buffer> {
  const { project, chapters } = getBook(pid)
  const children: any[] = []
  if (!chapterId) {
    children.push(...titlePage(project))
    children.push(new Paragraph({ children: [new PageBreak()] }))
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: 'Table of Contents', font: 'Georgia' })] }))
    children.push(new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-2' }))
    children.push(new Paragraph({ children: [new PageBreak()] }))
  }
  const list: any[] = chapterId ? chapters.filter((c: any) => c.id === chapterId) : chapters
  for (const c of list) {
    children.push(new Paragraph({
      heading: HeadingLevel.HEADING_1, spacing: { line: LINE_14 },
      children: [new TextRun({ text: c.title, font: 'Georgia' })], // H1 18pt via heading style
    }))
    children.push(...contentToParagraphs(c.content_md))
  }
  const doc = new Document({
    styles: {
      default: {
        document: { run: { font: 'Georgia', size: 24 } },
        heading1: { run: { font: 'Georgia', size: 36, bold: true } },   // 18pt
        heading2: { run: { font: 'Georgia', size: 28, bold: true } },   // 14pt
        heading3: { run: { font: 'Georgia', size: 24, bold: true } },
      },
    },
    features: { updateFields: true },
    sections: [{ properties: {}, children }],
  })
  return Packer.toBuffer(doc) as unknown as Promise<Buffer>
}

// ---------- PDF ----------

function sanitizePdf(s: string): string {
  return (s || '')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
    .replace(/[^\x00-\x7F]/g, '?')
}

export async function buildPdf(pid: string): Promise<Buffer> {
  const { project, chapters } = getBook(pid)
  const pdf = await PDFDocument.create()
  pdf.setTitle(project.title || 'Manuscript')
  if (project.author) pdf.setAuthor(project.author)
  const font = await pdf.embedFont(StandardFonts.TimesRoman)
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
  const W = 612, H = 792, M = 72
  const size = 12, lineH = size * 1.4
  let page = pdf.addPage([W, H])
  let y = H - M

  const newPage = () => { page = pdf.addPage([W, H]); y = H - M }
  const ensure = (h: number) => { if (y - h < M) newPage() }
  const drawLine = (text: string, f: typeof font, sz: number, lh: number) => {
    ensure(lh)
    page.drawText(text, { x: M, y: y - sz, size: sz, font: f, color: rgb(0, 0, 0) })
    y -= lh
  }
  const wrap = (text: string, f: typeof font, sz: number, maxW: number): string[] => {
    const words = text.split(/\s+/).filter(Boolean)
    const lines: string[] = []
    let cur = ''
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w
      if (f.widthOfTextAtSize(test, sz) <= maxW) cur = test
      else { if (cur) lines.push(cur); cur = w }
    }
    if (cur) lines.push(cur)
    return lines
  }

  // Title page
  const title = sanitizePdf(project.title)
  const tLines = wrap(title, bold, 22, W - 2 * M)
  y = H / 2 + 60
  for (const l of tLines) {
    const w = bold.widthOfTextAtSize(l, 22)
    page.drawText(l, { x: (W - w) / 2, y, size: 22, font: bold })
    y -= 30
  }
  if (project.subtitle) {
    y -= 10
    for (const l of wrap(sanitizePdf(project.subtitle), font, 14, W - 2 * M)) {
      const w = font.widthOfTextAtSize(l, 14)
      page.drawText(l, { x: (W - w) / 2, y, size: 14, font })
      y -= 20
    }
  }
  if (project.author) {
    y -= 30
    const w = font.widthOfTextAtSize(project.author, 14)
    page.drawText(sanitizePdf(project.author), { x: (W - w) / 2, y, size: 14, font })
  }

  // Chapters
  for (const c of chapters) {
    newPage()
    y -= 12
    for (const l of wrap(sanitizePdf(c.title), bold, 18, W - 2 * M)) drawLine(l, bold, 18, 24)
    y -= 10
    for (const raw of (c.content_md || '').split(/\r?\n/)) {
      const line = raw.trim()
      if (!line) { y -= lineH / 2; continue }
      const h = line.match(/^(#{1,3})\s+(.*)$/)
      if (h) {
        y -= 6
        for (const l of wrap(sanitizePdf(h[2]), bold, h[1].length === 1 ? 16 : 13, W - 2 * M)) drawLine(l, bold, h[1].length === 1 ? 16 : 13, 22)
        continue
      }
      const clean = sanitizePdf(stripInlineMd(line))
      for (const l of wrap(clean, font, size, W - 2 * M)) drawLine(l, font, size, lineH)
    }
  }
  return Buffer.from(await pdf.save())
}

// ---------- JSON full dump ----------

export function buildJsonDump(pid: string): string {
  const db = openProjectDb(pid)
  const dump: any = { exported_at: nowIso(), format: 'eljohn-full-dump-v1' }
  for (const table of ['projects', 'chapters', 'versions', 'research', 'glossary', 'comments', 'tracked_changes', 'publishing', 'activity']) {
    dump[table] = db.prepare(`SELECT * FROM ${table}`).all()
  }
  return JSON.stringify(dump, null, 2)
}

// ---------- ZIP backup / restore ----------

export function createBackup(pid: string, label: string | null): string {
  ensureDirs()
  const { project } = getProject(pid)
  const zip = new AdmZip()
  const dir = projectDir(pid)
  zip.addLocalFolder(dir, 'project')
  zip.addFile('dump.json', Buffer.from(buildJsonDump(pid), 'utf8'))
  const stamp = nowIso().replace(/[:.]/g, '-')
  const name = `${slugify(project.title)}-${label ? slugify(label) + '-' : ''}${stamp}.zip`
  const out = path.join(BACKUPS_DIR, name)
  zip.writeZip(out)
  pruneBackups(20)
  return out
}

export function listBackups(): any[] {
  ensureDirs()
  return fs.readdirSync(BACKUPS_DIR).filter(f => f.endsWith('.zip')).map(f => {
    const st = fs.statSync(path.join(BACKUPS_DIR, f))
    return { file: f, path: path.join(BACKUPS_DIR, f), size: st.size, created: st.mtime.toISOString() }
  }).sort((a, b) => b.created.localeCompare(a.created))
}

export function pruneBackups(keep: number) {
  const all = listBackups()
  for (const b of all.slice(keep)) {
    try { fs.unlinkSync(b.path) } catch { /* ignore */ }
  }
}

export function restoreBackup(zipPath: string): { projectId: string; title: string } {
  const zip = new AdmZip(zipPath)
  const dumpEntry = zip.getEntry('dump.json')
  if (!dumpEntry) throw new Error('Not an Eljohn backup ZIP (missing dump.json)')
  const dump = JSON.parse(dumpEntry.getData().toString('utf8'))
  const meta = (dump.projects && dump.projects[0]) || null
  if (!meta) throw new Error('Backup contains no project')
  const oldId = meta.id
  // restore under a fresh folder id to avoid clobbering an existing project
  const newId = slugify(meta.title) + '-r' + nowIso().slice(11, 19).replace(/[:.]/g, '') + Math.random().toString(36).slice(2, 5)
  const dir = path.join(projectDir(''), '..', 'projects', newId)
  fs.mkdirSync(dir, { recursive: true })
  zip.extractEntryTo('project/', dir, false, true)
  const dbPath = path.join(dir, 'project.db')
  if (!fs.existsSync(dbPath)) throw new Error('Backup ZIP has no project.db')
  // rewrite ids inside the restored DB so the restored copy is independent
  const Database = require('better-sqlite3')
  const db = new Database(dbPath)
  const rewire = (table: string, cols: string[]) => {
    const rows = db.prepare(`SELECT rowid, * FROM ${table}`).all() as any[]
    for (const r of rows) {
      const set: string[] = []
      const vals: any[] = []
      if (cols.includes('id')) { set.push('id=?'); vals.push(newId + '-' + (r.id || '').slice(-8)) }
      if (cols.includes('project_id')) { set.push('project_id=?'); vals.push(newId) }
      if (cols.includes('chapter_id') && r.chapter_id) { set.push('chapter_id=?'); vals.push(newId + '-' + (r.chapter_id || '').slice(-8)) }
      if (cols.includes('linked_chapter') && r.linked_chapter) { set.push('linked_chapter=?'); vals.push(newId + '-' + (r.linked_chapter || '').slice(-8)) }
      if (set.length) {
        vals.push(r.rowid)
        db.prepare(`UPDATE ${table} SET ${set.join(', ')} WHERE rowid=?`).run(...vals)
      }
    }
  }
  // remap chapter references first (chapter ids referenced in other tables)
  const chapters = db.prepare('SELECT id FROM chapters').all() as any[]
  const chapterMap = new Map<string, string>()
  for (const c of chapters) chapterMap.set(c.id, newId + '-' + c.id.slice(-8))
  for (const t of ['comments', 'tracked_changes', 'versions']) {
    const rows = db.prepare(`SELECT rowid, chapter_id FROM ${t}`).all() as any[]
    for (const r of rows) {
      const mapped = chapterMap.get(r.chapter_id)
      if (mapped) db.prepare(`UPDATE ${t} SET chapter_id=? WHERE rowid=?`).run(mapped, r.rowid)
    }
  }
  db.prepare('UPDATE chapters SET project_id=?').run(newId)
  db.prepare('UPDATE research SET project_id=?').run(newId)
  db.prepare('UPDATE publishing SET project_id=?').run(newId)
  db.prepare('UPDATE activity SET project_id=?').run(newId)
  db.prepare('UPDATE projects SET id=?').run(newId)
  db.close()
  return { projectId: newId, title: meta.title }
}
