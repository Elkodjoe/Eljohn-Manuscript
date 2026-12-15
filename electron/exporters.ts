import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, TableOfContents, PageBreak,
  Table, TableRow, TableCell, WidthType, ExternalHyperlink, FootnoteReferenceRun,
  Header, Footer, PageNumber, PageOrientation, BorderStyle, ShadingType, NumberFormat, LevelFormat,
  convertInchesToTwip,
} from 'docx'
import { parse, HTMLElement as PElement } from 'node-html-parser'
import AdmZip from 'adm-zip'
import fs from 'fs'
import path from 'path'
import { openProjectDb, projectDir, getProject, BACKUPS_DIR, ensureDirs, nowIso, slugify, uid, countWords, recordWordHistory, logActivity } from './db'
import { PAGE_SIZES } from './pageSetup'

// ---------- shared ----------

function getBook(pid: string) {
  const { project, chapters } = getProject(pid)
  return { project, chapters }
}

/** Stored content is rich HTML unless it is legacy markdown/plain text. */
export function isStoredHtml(s: string): boolean {
  const t = (s || '').trim()
  return /^<(p|div|h[1-6]|ul|ol|blockquote|pre|table|span|em|strong)\b/i.test(t)
}

// ---------- Markdown export (HTML -> Markdown via node-html-parser) ----------

function textOf(node: PElement): string { return node.text || '' }

function inlineToMd(el: PElement): string {
  let out = ''
  for (const child of el.childNodes) {
    if (child.nodeType === 3) { out += child.text || ''; continue }
    if (child.nodeType !== 1) continue
    const c = child as PElement
    const tag = c.rawTagName.toLowerCase()
    const inner = inlineToMd(c)
    switch (tag) {
      case 'b': case 'strong': out += '**' + inner + '**'; break
      case 'i': case 'em': out += '*' + inner + '*'; break
      case 'u': out += '<u>' + inner + '</u>'; break
      case 's': case 'strike': case 'del': out += '~~' + inner + '~~'; break
      case 'sub': out += '<sub>' + inner + '</sub>'; break
      case 'sup': out += '<sup>' + inner + '</sup>'; break
      case 'a': out += '[' + inner + '](' + (c.getAttribute('href') || '') + ')'; break
      case 'code': out += '`' + inner + '`'; break
      case 'br': out += '\n'; break
      case 'span': {
        const color = (c.getAttribute('style') || '').match(/color\s*:\s*([^;]+)/i)
        out += color && inner.trim() ? `<span style="color:${color[1].trim()}">${inner}</span>` : inner
        break
      }
      default: out += inner
    }
  }
  return out
}

export function htmlToMarkdownMain(html: string): string {
  const root = parse(html || '', { blockTextElements: { script: false, style: false, pre: true } })
  const out: string[] = []
  const walk = (el: PElement, indent = '') => {
    for (const child of el.childNodes) {
      if (child.nodeType !== 1) { if (child.text?.trim()) out.push(child.text.trim()); continue }
      const c = child as PElement
      const tag = (c.rawTagName || '').toLowerCase()
      switch (tag) {
        case 'h1': out.push('# ' + inlineToMd(c).trim()); break
        case 'h2': out.push('## ' + inlineToMd(c).trim()); break
        case 'h3': out.push('### ' + inlineToMd(c).trim()); break
        case 'blockquote': out.push('> ' + inlineToMd(c).trim()); break
        case 'pre': out.push('    ' + textOf(c).trim()); break
        case 'hr': out.push('---'); break
        case 'ul': case 'ol': {
          let i = 1
          for (const li of c.querySelectorAll(':scope > li')) {
            const nested = li.querySelectorAll(':scope > ul, :scope > ol')
            const cloneText = inlineToMd(li).trim().replace(/\n+/g, ' ')
            out.push(indent + (tag === 'ol' ? `${i}. ` : '- ') + cloneText)
            for (const n of nested) walk(n.parentNode as any, indent + '  ')
            i++
          }
          break
        }
        case 'table': {
          const rows = c.querySelectorAll('tr')
          rows.forEach((tr, ri) => {
            const cells = tr.querySelectorAll('td,th').map(td => inlineToMd(td).trim().replace(/\|/g, '\\|'))
            out.push('| ' + cells.join(' | ') + ' |')
            if (ri === 0) out.push('|' + cells.map(() => '---').join('|') + '|')
          })
          break
        }
        case 'div': {
          const cls = c.getAttribute('class') || ''
          if (cls.includes('pagebreak')) { out.push('[page break]'); break }
          if (cls.includes('toc')) break
          out.push(inlineToMd(c).trim())
          break
        }
        case 'p': out.push(inlineToMd(c).trim()); break
        default: out.push(inlineToMd(c).trim())
      }
    }
  }
  walk(root)
  return out.filter(l => l !== '').join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

export function bookToMarkdown(project: any, chapters: any[]): string {
  const parts: string[] = [`# ${project.title}`, '']
  if (project.subtitle) parts.push(`*${project.subtitle}*`, '')
  if (project.author) parts.push(`by ${project.author}`, '')
  for (const c of chapters) {
    const body = isStoredHtml(c.content_md) ? htmlToMarkdownMain(c.content_md) : (c.content_md || '')
    parts.push('', `# ${c.title}`, '', body, '')
  }
  return parts.join('\n')
}

// ---------- style parsing ----------

type Styles = Record<string, string>

function parseStyle(el: PElement): Styles {
  const out: Styles = {}
  for (const part of (el.getAttribute('style') || '').split(';')) {
    const idx = part.indexOf(':')
    if (idx === -1) continue
    out[part.slice(0, idx).trim().toLowerCase()] = part.slice(idx + 1).trim()
  }
  return out
}

type RunFmt = {
  bold?: boolean; italics?: boolean; underline?: boolean; strike?: boolean
  subScript?: boolean; superScript?: boolean
  color?: string; shading?: string; font?: string; size?: number // half-points
}

/** Convert internal run format to docx IRunOptions (underline/shading typing). */
function runOpts(fmt: RunFmt): any {
  const out: any = { ...fmt }
  if (out.underline) out.underline = {}
  if (out.shading) { out.shading = { type: ShadingType.CLEAR, fill: out.shading } }
  return out
}

function styleToFmt(st: Styles, base: RunFmt): RunFmt {
  const fmt: RunFmt = { ...base }
  if (st['font-weight'] === 'bold' || st['font-weight'] === '700') fmt.bold = true
  if (st['font-style'] === 'italic') fmt.italics = true
  const deco = (st['text-decoration'] || st['text-decoration-line'] || '')
  if (deco.includes('underline')) fmt.underline = true
  if (deco.includes('line-through')) fmt.strike = true
  if (st['vertical-align'] === 'super') fmt.superScript = true
  if (st['vertical-align'] === 'sub') fmt.subScript = true
  if (st['color'] && /^#?[0-9a-f]{3,8}$/i.test(st['color'])) fmt.color = st['color'].replace('#', '').toUpperCase()
  if (st['background-color'] && /^#?[0-9a-f]{3,8}$/i.test(st['background-color'])) fmt.shading = st['background-color'].replace('#', '').toUpperCase()
  if (st['font-family']) fmt.font = st['font-family'].split(',')[0].replace(/["']/g, '').trim()
  if (st['font-size']) {
    const m = st['font-size'].match(/^([\d.]+)\s*(px|pt)?$/)
    if (m) fmt.size = m[2] === 'pt' ? Math.round(parseFloat(m[1]) * 2) : Math.round(parseFloat(m[1]) * 1.5)
  }
  return fmt
}

const TAG_FMT: Record<string, RunFmt> = {
  b: { bold: true }, strong: { bold: true }, i: { italics: true }, em: { italics: true },
  u: { underline: true }, s: { strike: true }, strike: { strike: true }, del: { strike: true },
  sub: { subScript: true }, sup: { superScript: true },
}

// ---------- HTML -> DOCX ----------

type DocxBuild = { children: any[]; footnotes: Record<number, { children: Paragraph[] }> }

function spacingFrom(st: Styles, defaults: { line?: number }) {
  const spacing: any = {}
  if (st['line-height']) {
    const n = parseFloat(st['line-height'])
    if (!isNaN(n) && n >= 0.5 && n <= 4) spacing.line = Math.round(240 * n)
  } else if (defaults.line) spacing.line = defaults.line
  if (st['margin-top']) { const pt = parseFloat(st['margin-top']); if (!isNaN(pt)) spacing.before = Math.round(pt * 20) }
  if (st['margin-bottom']) { const pt = parseFloat(st['margin-bottom']); if (!isNaN(pt)) spacing.after = Math.round(pt * 20) }
  return Object.keys(spacing).length ? spacing : undefined
}

function alignmentFrom(st: Styles): any | undefined {
  const a = (st['text-align'] || '').toLowerCase()
  if (a === 'center') return AlignmentType.CENTER
  if (a === 'right') return AlignmentType.RIGHT
  if (a === 'justify') return AlignmentType.JUSTIFIED
  return undefined
}

class DocxBuilder {
  footnotes: Record<number, { children: Paragraph[] }> = {}
  fnSeq = 0

  inlineRuns(el: PElement, fmt: RunFmt): any[] {
    const runs: any[] = []
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        const text = (child.text || '').replace(/\s+/g, ' ')
        if (text) runs.push(new TextRun({ text, ...runOpts(fmt) }))
        continue
      }
      if (child.nodeType !== 1) continue
      const c = child as PElement
      const tag = (c.rawTagName || '').toLowerCase()
      if (tag === 'br') { runs.push(new TextRun({ text: '', break: 1, ...runOpts(fmt) })); continue }
      const cf = styleToFmt(parseStyle(c), { ...fmt, ...(TAG_FMT[tag] || {}) })
      if (tag === 'sup' && (c.getAttribute('class') || '').includes('fn')) {
        this.fnSeq += 1
        const n = this.fnSeq
        this.footnotes[n] = { children: [new Paragraph({ children: [new TextRun({ text: c.getAttribute('data-fn') || c.text || '' })] })] }
        runs.push(new FootnoteReferenceRun(n))
        continue
      }
      if (tag === 'a') {
        const href = c.getAttribute('href') || ''
        if (/^https?:/i.test(href)) {
          runs.push(new ExternalHyperlink({ link: href, children: this.inlineRuns(c, { ...cf, style: 'Hyperlink' } as any) }))
          continue
        }
      }
      runs.push(...this.inlineRuns(c, cf))
    }
    return runs
  }

  blockParagraph(el: PElement, base: RunFmt): Paragraph {
    const st = parseStyle(el)
    const cls = el.getAttribute('class') || ''
    const indent: any = {}
    if (st['margin-left']) { const px = parseFloat(st['margin-left']); if (!isNaN(px) && px) indent.left = Math.round(px * 15) }
    if (st['text-indent']) { const px = parseFloat(st['text-indent']); if (!isNaN(px) && px) indent.firstLine = Math.round(px * 15) }
    let size = base.size, bold = base.bold, italics = base.italics, color = base.color
    let alignment = alignmentFrom(st)
    if (cls.includes('st-title')) { size = 44; bold = true; alignment = AlignmentType.CENTER }
    if (cls.includes('st-caption')) { size = 20; italics = true; color = '666666'; alignment = AlignmentType.CENTER }
    const tag = (el.rawTagName || '').toLowerCase()
    const heading = tag === 'h1' ? HeadingLevel.HEADING_1 : tag === 'h2' ? HeadingLevel.HEADING_2 : tag === 'h3' ? HeadingLevel.HEADING_3 : undefined
    return new Paragraph({
      heading,
      alignment,
      spacing: spacingFrom(st, { line: 336 }),
      indent: Object.keys(indent).length ? indent : undefined,
      keepNext: !!heading || cls.includes('st-title') || undefined,
      children: this.inlineRuns(el, { ...base, size, bold, italics, color }),
    })
  }

  listItems(list: PElement, ordered: boolean, level: number, base: RunFmt): any[] {
    const out: any[] = []
    let i = 1
    for (const li of list.querySelectorAll(':scope > li')) {
      const para = new Paragraph({
        spacing: { line: 336 },
        ...(ordered ? { numbering: { reference: 'eljohn-num', level } } : { bullet: { level } }),
        children: this.inlineRuns(li, base),
      })
      out.push(para)
      for (const nested of li.querySelectorAll(':scope > ul, :scope > ol')) {
        out.push(...this.listItems(nested as PElement, (nested as PElement).rawTagName.toLowerCase() === 'ol', Math.min(level + 1, 2), base))
      }
      i++
    }
    return out
  }

  table(el: PElement, base: RunFmt): Table {
    const rows = el.querySelectorAll('tr').map(tr => {
      const cells = tr.querySelectorAll('td,th').map(cell => {
        const colspan = parseInt(cell.getAttribute('colspan') || '1', 10) || 1
        const paras: Paragraph[] = [new Paragraph({
          spacing: { line: 336 },
          children: this.inlineRuns(cell as PElement, base),
        })]
        return new TableCell({
          columnSpan: colspan > 1 ? colspan : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          children: paras,
        })
      })
      return new TableRow({ children: cells })
    })
    const border = { style: BorderStyle.SINGLE, size: 4, color: '999999' }
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
      rows,
    })
  }

  convert(html: string): DocxBuild {
    const root = parse(html || '<p></p>', { blockTextElements: { script: false, style: false, pre: true } })
    const children: any[] = []
    const base: RunFmt = {}
    for (const child of root.childNodes) {
      if (child.nodeType !== 1) continue
      const el = child as PElement
      const tag = (el.rawTagName || '').toLowerCase()
      const cls = el.getAttribute('class') || ''
      if (cls.includes('toc')) continue
      switch (tag) {
        case 'h1': case 'h2': case 'h3': case 'p': case 'div':
          children.push(this.blockParagraph(el, base)); break
        case 'blockquote':
          children.push(new Paragraph({
            spacing: { line: 336 }, indent: { left: 720 },
            children: this.inlineRuns(el, { ...base, italics: true }),
          })); break
        case 'pre':
          children.push(new Paragraph({
            spacing: { line: 276 },
            shading: { type: ShadingType.CLEAR, fill: 'F2F2F2' },
            children: this.inlineRuns(el, { ...base, font: 'Courier New', size: 20 }),
          })); break
        case 'ul': children.push(...this.listItems(el, false, 0, base)); break
        case 'ol': children.push(...this.listItems(el, true, 0, base)); break
        case 'table': children.push(this.table(el, base)); children.push(new Paragraph('')); break
        case 'hr':
          children.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '888888' } }, children: [] })); break
        default:
          children.push(this.blockParagraph(el, base))
      }
    }
    if (!children.length) children.push(new Paragraph(''))
    return { children, footnotes: this.footnotes }
  }
}

function stripTagsForCount(s: string): number {
  const t = (s || '').replace(/<[^>]+>/g, ' ').trim()
  const m = t.match(/\S+/g)
  return m ? m.length : 0
}

function titlePage(project: any): Paragraph[] {
  const p: Paragraph[] = []
  p.push(new Paragraph({ spacing: { before: 2400 }, children: [] }))
  p.push(new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { line: 336 },
    children: [new TextRun({ text: project.title, font: 'Georgia', size: 44, bold: true })],
  }))
  if (project.subtitle) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { line: 336 },
      children: [new TextRun({ text: project.subtitle, font: 'Georgia', size: 28, italics: true })],
    }))
  }
  if (project.author) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 1200, line: 336 },
      children: [new TextRun({ text: project.author, font: 'Georgia', size: 28 })],
    }))
  }
  if (project.isbn) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 600, line: 336 },
      children: [new TextRun({ text: 'ISBN ' + project.isbn, font: 'Georgia', size: 22 })],
    }))
  }
  if (project.copyright) {
    p.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 200, line: 336 },
      children: [new TextRun({ text: project.copyright, font: 'Georgia', size: 22 })],
    }))
  }
  return p
}

function parsePageSettingsMain(raw: unknown): any {
  const def = {
    pageSize: 'A4', customW: 8.27, customH: 11.69, orientation: 'portrait',
    margins: { top: 1, bottom: 1, left: 1, right: 1 },
    columns: 1, headerText: '', footerText: '', pageNumber: 'none',
    differentFirstPage: false, headerDistance: 0.5, footerDistance: 0.5,
    pageColor: 'white', defaultFont: 'Georgia', defaultSize: 12, lineNumbers: false, exportBackground: false,
  }
  if (!raw) return def
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw
    return { ...def, ...obj, margins: { ...def.margins, ...(obj.margins || {}) } }
  } catch { return def }
}

function inchesToTwips(inches: number): number { return Math.round(inches * 1440) }

function pageSectionProperties(settings: any): any {
  const [wIn, hIn] = settings.pageSize === 'Custom'
    ? [settings.customW, settings.customH]
    : PAGE_SIZES[settings.pageSize]
  const landscape = settings.orientation === 'landscape'
  const width = inchesToTwips(landscape ? Math.max(wIn, hIn) : Math.min(wIn, hIn))
  const height = inchesToTwips(landscape ? Math.min(wIn, hIn) : Math.max(wIn, hIn))
  const props: any = {
    page: {
      size: { width, height, orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
      margin: {
        top: inchesToTwips(settings.margins.top), bottom: inchesToTwips(settings.margins.bottom),
        left: inchesToTwips(settings.margins.left), right: inchesToTwips(settings.margins.right),
        header: inchesToTwips(settings.headerDistance || 0.5), footer: inchesToTwips(settings.footerDistance || 0.5),
      },
    },
    column: settings.columns > 1 ? { space: 432, count: settings.columns } : undefined,
    titlePage: settings.differentFirstPage || undefined,
    lineNumbers: settings.lineNumbers ? { countBy: 1, restart: 'newPage' as any } : undefined,
  }
  return props
}

function pageNumberRun(): TextRun {
  return new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '888888' })
}

function buildHeaderFooter(settings: any): { header: Header | undefined; footer: Footer | undefined; firstHeader: Header | undefined; firstFooter: Footer | undefined } {
  const wantHeader = (settings.headerText || '').length > 0 || (settings.pageNumber || '').startsWith('top')
  const wantFooter = (settings.footerText || '').length > 0 || (settings.pageNumber || '').startsWith('bottom')
  const numPos = settings.pageNumber || 'none'
  const headerPara = new Paragraph({
    alignment: numPos === 'top-right' ? AlignmentType.RIGHT : AlignmentType.LEFT,
    tabStops: numPos === 'top-right' ? [{ type: 'right' as any, position: 9000 }] : undefined,
    children: [
      ...(settings.headerText ? [new TextRun({ text: settings.headerText, size: 18, color: '888888' })] : []),
      ...(numPos.startsWith('top') ? [new TextRun({ text: settings.headerText ? '\t' : '', size: 18 }), pageNumberRun()] : []),
    ],
  })
  const footerPara = new Paragraph({
    alignment: numPos === 'bottom-right' ? AlignmentType.RIGHT : AlignmentType.LEFT,
    tabStops: numPos === 'bottom-right' ? [{ type: 'right' as any, position: 9000 }] : undefined,
    children: [
      ...(settings.footerText ? [new TextRun({ text: settings.footerText, size: 18, color: '888888' })] : []),
      ...(numPos.startsWith('bottom') ? [new TextRun({ text: settings.footerText ? '\t' : '', size: 18 }), pageNumberRun()] : []),
    ],
  })
  return {
    header: wantHeader ? new Header({ children: [headerPara] }) : undefined,
    footer: wantFooter ? new Footer({ children: [footerPara] }) : undefined,
    firstHeader: new Header({ children: [new Paragraph('')] }),
    firstFooter: new Footer({ children: [new Paragraph('')] }),
  }
}

export async function buildDocx(pid: string, chapterId: string | null): Promise<Buffer> {
  const { project, chapters } = getBook(pid)
  const settings = parsePageSettingsMain((project as any).page_settings)
  const builder = new DocxBuilder()
  const children: any[] = []
  let allFootnotes: Record<number, { children: Paragraph[] }> = {}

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
      heading: HeadingLevel.HEADING_1, spacing: { line: 336 }, keepNext: true,
      children: [new TextRun({ text: c.title, font: 'Georgia' })],
    }))
    const converted = isStoredHtml(c.content_md)
      ? builder.convert(c.content_md)
      : { children: legacyMarkdownParagraphs(c.content_md), footnotes: {} }
    children.push(...converted.children)
    allFootnotes = { ...allFootnotes, ...converted.footnotes }
  }

  const { header, footer, firstHeader, firstFooter } = buildHeaderFooter(settings)
  const sectionProps = { ...pageSectionProperties(settings), headers: { default: header, first: firstHeader }, footers: { default: footer, first: firstFooter } }

  const doc = new Document({
    styles: {
      default: {
        document: { run: { font: settings.defaultFont || 'Georgia', size: (settings.defaultSize || 12) * 2 } },
        heading1: { run: { font: settings.defaultFont || 'Georgia', size: 36, bold: true } },
        heading2: { run: { font: settings.defaultFont || 'Georgia', size: 28, bold: true } },
        heading3: { run: { font: settings.defaultFont || 'Georgia', size: 24, bold: true } },
      },
    },
    numbering: {
      config: [{
        reference: 'eljohn-num',
        levels: [
          { level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START },
          { level: 1, format: LevelFormat.DECIMAL, text: '%1.%2', alignment: AlignmentType.START },
          { level: 2, format: LevelFormat.DECIMAL, text: '%1.%2.%3', alignment: AlignmentType.START },
        ],
      }],
    },
    background: settings.exportBackground && settings.pageColor !== 'white'
      ? { color: settings.pageColor === 'cream' ? 'FDF6E3' : 'E8E8E8' }
      : undefined,
    footnotes: Object.keys(allFootnotes).length ? allFootnotes : undefined,
    features: { updateFields: true },
    sections: [{ properties: sectionProps, children }],
  })
  return Packer.toBuffer(doc) as unknown as Promise<Buffer>
}

// Legacy markdown chapters (not yet opened in the editor) keep their old rendering.
function legacyMarkdownParagraphs(md: string): Paragraph[] {
  const out: Paragraph[] = []
  const lines = (md || '').split(/\r?\n/)
  let para: string[] = []
  const flush = () => {
    if (para.length) {
      out.push(new Paragraph({ spacing: { line: 336 }, children: [new TextRun({ text: stripInlineMd(para.join(' ')), font: 'Georgia', size: 24 })] }))
      para = []
    }
  }
  for (const raw of lines) {
    const line = raw.trimEnd()
    if (!line.trim()) { flush(); continue }
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      flush()
      const level = h[1].length === 1 ? HeadingLevel.HEADING_1 : h[1].length === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3
      out.push(new Paragraph({ heading: level, spacing: { line: 336 }, children: [new TextRun({ text: h[2], font: 'Georgia' })] }))
      continue
    }
    if (/^>\s?/.test(line)) {
      flush()
      out.push(new Paragraph({
        spacing: { line: 336 }, indent: { left: 480 },
        children: [new TextRun({ text: line.replace(/^>\s?/, ''), font: 'Georgia', size: 24, italics: true })],
      }))
      continue
    }
    if (/^[-*]\s+/.test(line)) {
      flush()
      out.push(new Paragraph({
        spacing: { line: 336 }, bullet: { level: 0 },
        children: [new TextRun({ text: line.replace(/^[-*]\s+/, ''), font: 'Georgia', size: 24 })],
      }))
      continue
    }
    para.push(line)
  }
  flush()
  return out
}

export function stripInlineMd(s: string): string {
  return s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/~~(.+?)~~/g, '$1')
    .replace(/`(.+?)`/g, '$1').replace(/<u>(.+?)<\/u>/g, '$1')
    .replace(/<div align="(left|center|right)">\n?([\s\S]*?)\n?<\/div>/g, '$2')
    .replace(/\[(.+?)\]\(.+?\)/g, '$1')
}

// ---------- PDF print HTML (rendered by the Chromium engine in main.ts) ----------

export function buildPrintHtml(pid: string, chapterId: string | null): string {
  const { project, chapters } = getBook(pid)
  const settings = parsePageSettingsMain((project as any).page_settings)
  const list: any[] = chapterId ? chapters.filter((c: any) => c.id === chapterId) : chapters
  const body: string[] = []
  if (!chapterId) {
    body.push(`<div class="titlepage"><h1 class="book-title">${esc(project.title)}</h1>`)
    if (project.subtitle) body.push(`<p class="book-subtitle">${esc(project.subtitle)}</p>`)
    if (project.author) body.push(`<p class="book-author">${esc(project.author)}</p>`)
    if (project.isbn) body.push(`<p class="book-meta">ISBN ${esc(project.isbn)}</p>`)
    if (project.copyright) body.push(`<p class="book-meta">${esc(project.copyright)}</p>`)
    body.push('</div>')
    // static TOC
    body.push('<div class="toc-page"><h1>Contents</h1>')
    for (const c of list) {
      body.push(`<p class="toc-item">${esc(c.title)}</p>`)
      if (isStoredHtml(c.content_md)) {
        const root = parse(c.content_md)
        for (const h of root.querySelectorAll('h1, h2')) {
          body.push(`<p class="toc-item toc-l2">${esc(h.text)}</p>`)
        }
      }
    }
    body.push('</div>')
  }
  for (const c of list) {
    body.push(`<h1>${esc(c.title)}</h1>`)
    const inner = isStoredHtml(c.content_md) ? c.content_md : `<p>${esc(stripInlineMd(c.content_md || ''))}</p>`
    body.push(settings.columns > 1 ? `<div class="book-columns">${inner}</div>` : inner)
  }
  const bg = settings.exportBackground && settings.pageColor === 'cream' ? '#fdf6e3' : settings.exportBackground && settings.pageColor === 'lightgrey' ? '#e8e8e8' : '#ffffff'
  const font = settings.defaultFont || 'Georgia'
  const cols = settings.columns > 1 ? `.book-columns { column-count: ${settings.columns}; column-gap: 24pt }` : ''
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box }
    body { font-family: '${font}', Georgia, serif; font-size: ${settings.defaultSize || 12}pt; line-height: 1.5; color: #111; background: ${bg}; margin: 0 }
    ${cols}
    h1 { font-size: 18pt; margin: 0 0 12pt; page-break-before: always; page-break-after: avoid }
    h2 { font-size: 14pt; margin: 14pt 0 8pt; page-break-after: avoid }
    h3 { font-size: 12pt; margin: 12pt 0 6pt; page-break-after: avoid }
    p { margin: 0 0 8pt; text-align: justify }
    blockquote { margin: 8pt 0 8pt 24pt; font-style: italic }
    pre { background: #f2f2f2; font-family: 'Courier New', monospace; font-size: 10pt; padding: 6pt }
    table { border-collapse: collapse; width: 100% }
    td, th { border: 1px solid #999; padding: 4pt 6pt }
    hr { border: none; border-bottom: 1px solid #888 }
    .pagebreak { page-break-after: always }
    .img-ph { color: #888; text-align: center; border: 1px dashed #bbb; padding: 10pt; margin: 8pt 0 }
    .caption { font-size: 10pt; color: #666; text-align: center; font-style: italic }
    sup.fn { font-size: 8pt }
    .st-title { font-size: 22pt; font-weight: bold; text-align: center }
    .titlepage { text-align: center; page-break-after: always }
    .book-title { font-size: 22pt; font-weight: bold; margin-top: 200pt; page-break-before: auto }
    .book-subtitle { font-size: 14pt; font-style: italic }
    .book-author { font-size: 14pt; margin-top: 40pt }
    .book-meta { font-size: 11pt; color: #444 }
    .toc-page { page-break-after: always }
    .toc-item { text-align: left; margin: 4pt 0 }
    .toc-l2 { margin-left: 18pt; font-size: 11pt }
  </style></head><body>${body.join('\n')}</body></html>`
}

function esc(s: string): string {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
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

// ---------- Project ZIP export (portable: chapters as .md + project.json + manifest) ----------

export function exportProjectZip(pid: string): { path: string; count: number; words: number } {
  ensureDirs()
  const { project, chapters } = getProject(pid)
  const zip = new AdmZip()
  let words = 0
  chapters.forEach((c: any, i: number) => {
    const n = String(i + 1).padStart(2, '0')
    const name = `${n}-${slugify(c.title || 'chapter')}.md`
    zip.addFile(`chapters/${name}`, Buffer.from(c.content_md || '', 'utf8'))
    words += c.word_count || 0
  })
  zip.addFile('project.json', Buffer.from(buildJsonDump(pid), 'utf8'))
  const crypto = require('crypto') as typeof import('crypto')
  const manifest: Record<string, string> = {}
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue
    manifest[entry.entryName] = crypto.createHash('sha256').update(entry.getData()).digest('hex')
  }
  zip.addFile('manifest.json', Buffer.from(JSON.stringify({ format: 'eljohn-project-manifest-v1', files: manifest }, null, 2), 'utf8'))
  const stamp = nowIso().replace(/[:.]/g, '-')
  const dir = path.join(projectDir(pid), 'exports')
  fs.mkdirSync(dir, { recursive: true })
  const out = path.join(dir, `${slugify(project.title)}-project-${stamp}.zip`)
  zip.writeZip(out)
  logActivity(openProjectDb(pid), pid, `Project ZIP exported: ${chapters.length} chapters, ${words.toLocaleString()} words`)
  return { path: out, count: chapters.length, words }
}

// ---------- ZIP backup / restore ----------

export function createBackup(pid: string, label: string | null): string {
  ensureDirs()
  const { project } = getProject(pid)
  const zip = new AdmZip()
  const dir = projectDir(pid)
  zip.addLocalFolder(dir, 'project')
  zip.addFile('dump.json', Buffer.from(buildJsonDump(pid), 'utf8'))
  // preservation manifest: SHA-256 of every archived file
  const manifest: Record<string, string> = {}
  const crypto = require('crypto') as typeof import('crypto')
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue
    manifest[entry.entryName] = crypto.createHash('sha256').update(entry.getData()).digest('hex')
  }
  zip.addFile('manifest.json', Buffer.from(JSON.stringify({ format: 'eljohn-backup-manifest-v1', files: manifest }, null, 2), 'utf8'))
  const stamp = nowIso().replace(/[:.]/g, '-')
  const name = `${slugify(project.title)}-${label ? slugify(label) + '-' : ''}${stamp}.zip`
  const out = path.join(BACKUPS_DIR, name)
  zip.writeZip(out)
  pruneBackups(20)
  return out
}

/** Verify every checksum in a backup's manifest without restoring. */
export function validateBackup(zipPath: string): { ok: boolean; checked: number; errors: string[]; hasManifest: boolean } {
  const zip = new AdmZip(zipPath)
  const entry = zip.getEntry('manifest.json')
  if (!entry) return { ok: true, checked: 0, errors: [], hasManifest: false }
  const crypto = require('crypto') as typeof import('crypto')
  const manifest = JSON.parse(entry.getData().toString('utf8')) as { files: Record<string, string> }
  const errors: string[] = []
  let checked = 0
  for (const [name, expected] of Object.entries(manifest.files)) {
    const e = zip.getEntry(name)
    if (!e) { errors.push('missing from archive: ' + name); continue }
    const actual = crypto.createHash('sha256').update(e.getData()).digest('hex')
    if (actual !== expected) errors.push('checksum mismatch: ' + name)
    checked++
  }
  return { ok: errors.length === 0, checked, errors, hasManifest: true }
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

export function restoreBackup(zipPath: string): { projectId: string; title: string; validation: { ok: boolean; checked: number; errors: string[]; hasManifest: boolean } } {
  const validation = validateBackup(zipPath)
  if (validation.hasManifest && !validation.ok) {
    throw new Error('Backup failed integrity check — file(s) altered or corrupt:\n' + validation.errors.join('\n'))
  }
  const zip = new AdmZip(zipPath)
  const dumpEntry = zip.getEntry('dump.json')
  if (!dumpEntry) throw new Error('Not an Eljohn backup ZIP (missing dump.json)')
  const dump = JSON.parse(dumpEntry.getData().toString('utf8'))
  const meta = (dump.projects && dump.projects[0]) || null
  if (!meta) throw new Error('Backup contains no project')
  const newId = slugify(meta.title) + '-r' + nowIso().slice(11, 19).replace(/[:.]/g, '') + Math.random().toString(36).slice(2, 5)
  const dir = path.join(projectDir(''), '..', 'projects', newId)
  fs.mkdirSync(dir, { recursive: true })
  zip.extractEntryTo('project/', dir, false, true)
  const dbPath = path.join(dir, 'project.db')
  if (!fs.existsSync(dbPath)) throw new Error('Backup ZIP has no project.db')
  const Database = require('better-sqlite3')
  const db = new Database(dbPath)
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
  return { projectId: newId, title: meta.title, validation }
}

// keep tree-shaking honest: countWords re-export for main.ts
export { stripTagsForCount as htmlWordCount }
export { convertInchesToTwip }

// ---------- manuscript numbering (front matter excluded, optional per-volume restart) ----------

export function chapterDisplayNumbers(project: any, chapters: any[]): { id: string; number: number | null; label: string }[] {
  const out: { id: string; number: number | null; label: string }[] = []
  let n = 0
  let lastVolume: string | null = null
  for (const c of chapters) {
    if (c.kind === 'front') { out.push({ id: c.id, number: null, label: c.title }); continue }
    if (c.kind !== 'chapter') { out.push({ id: c.id, number: null, label: c.title }); continue }
    if (project.numbering_restart && c.volume_id && c.volume_id !== lastVolume) n = 0
    lastVolume = c.volume_id || null
    n++
    out.push({ id: c.id, number: n, label: `Chapter ${n}` })
  }
  return out
}

// ---------- duplicate chapter detection ----------

export function findDuplicates(pid: string): { hash: string; chapters: { id: string; title: string; words: number }[] }[] {
  const crypto = require('crypto') as typeof import('crypto')
  const db = openProjectDb(pid)
  const rows = db.prepare('SELECT id, title, content_md, word_count FROM chapters WHERE project_id=?').all(pid) as any[]
  const groups = new Map<string, { id: string; title: string; words: number }[]>()
  for (const r of rows) {
    const text = (r.content_md || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
    if (!text) continue
    const h = crypto.createHash('sha256').update(text).digest('hex')
    const arr = groups.get(h) || []
    arr.push({ id: r.id, title: r.title, words: r.word_count || 0 })
    groups.set(h, arr)
  }
  return Array.from(groups.entries())
    .filter(([, chs]) => chs.length > 1)
    .map(([hash, chs]) => ({ hash: hash.slice(0, 12), chapters: chs }))
}

// ---------- project health check (general, works for any book) ----------

export function buildHealthReport(pid: string) {
  const { project, chapters } = getProject(pid)

  const emptyChapters = chapters
    .filter((c: any) => (c.word_count || 0) === 0)
    .map((c: any) => ({ id: c.id, title: c.title, kind: c.kind || 'chapter' }))

  // ordering problems: within the same kind group, order_index ties mean broken ordering
  const outOfOrder: { id: string; title: string }[] = []
  let lastKind = ''
  let lastIndex = -1
  for (const c of chapters as any[]) {
    const kind = c.kind || 'chapter'
    if (kind !== lastKind) { lastKind = kind; lastIndex = (c.order_index ?? 0) - 1 }
    if ((c.order_index ?? 0) <= lastIndex) {
      outOfOrder.push({ id: c.id, title: c.title })
    }
    lastIndex = c.order_index ?? 0
  }

  const duplicates = findDuplicates(pid)

  // numbering gaps: numbered chapters should form 1..N without holes
  const numbered = chapterDisplayNumbers(project, chapters)
    .filter((x: any) => x.number != null)
    .map((x: any) => x.number as number)
  const numberingGaps: number[] = []
  if (numbered.length > 0) {
    const max = Math.max(...numbered)
    const seen = new Set(numbered)
    for (let n = 1; n <= max; n++) if (!seen.has(n)) numberingGaps.push(n)
  }

  const totalWords = chapters.reduce((s: number, c: any) => s + (c.word_count || 0), 0)
  return {
    emptyChapters,
    outOfOrder,
    duplicates,
    numberingGaps,
    totals: {
      chapters: chapters.length,
      words: totalWords,
      front: chapters.filter((c: any) => c.kind === 'front').length,
      appendix: chapters.filter((c: any) => c.kind === 'appendix').length,
      back: chapters.filter((c: any) => c.kind === 'back').length,
      numbered: numbered.length,
    },
    checkedAt: nowIso(),
  }
}

// ---------- empty-chapter recovery: restore ONE chapter from a JSON dump or backup ZIP ----------

export function restoreChapterFromBuffer(pid: string, chapterId: string, fileName: string, buf: Buffer, pickIndex?: number): any {
  let payload: any
  if ((fileName || '').toLowerCase().endsWith('.zip')) {
    const AdmZip = require('adm-zip') as typeof import('adm-zip')
    const zip = new AdmZip(buf)
    const dumpEntry = zip.getEntry('dump.json')
    if (!dumpEntry) throw new Error('This ZIP has no dump.json — not an Eljohn backup.')
    payload = JSON.parse(dumpEntry.getData().toString('utf8'))
  } else {
    payload = JSON.parse(buf.toString('utf8'))
  }

  // accept the import format {chapters:[...]} and the full-dump format (chapters table rows)
  const rows: any[] = Array.isArray(payload?.chapters) ? payload.chapters : []
  if (rows.length === 0) throw new Error('This file has no chapters to restore from.')
  const candidates = rows.map((r, i) => ({ index: i, title: r.title || `Untitled ${i + 1}`, words: countWords(r.content_md || r.content || '') }))

  const db = openProjectDb(pid)
  const target = db.prepare('SELECT * FROM chapters WHERE id=? AND project_id=?').get(chapterId, pid) as any
  if (!target) throw new Error('Chapter not found in this project')

  let picked: any = null
  if (typeof pickIndex === 'number' && pickIndex >= 0 && pickIndex < rows.length) {
    picked = rows[pickIndex]
  } else {
    const norm = (s: string) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ')
    picked = rows.find(r => norm(r.title) === norm(target.title)) || null
  }
  if (!picked) return { matched: false, candidates, targetTitle: target.title }

  const content = picked.content_md || picked.content || ''
  // version protection: keep current content before overwriting
  db.prepare('INSERT INTO versions(id,chapter_id,content_md,created_at,label) VALUES(?,?,?,?,?)')
    .run(uid(), chapterId, target.content_md || '', nowIso(), 'Before restore from file: ' + (fileName || 'unknown'))
  db.prepare('UPDATE chapters SET content_md=?, word_count=?, updated_at=? WHERE id=?')
    .run(content, countWords(content), nowIso(), chapterId)
  recordWordHistory(db, pid, 0)
  logActivity(db, pid, `Restored "${target.title}" from ${fileName} (${countWords(content)} words)`)
  return { matched: true, title: target.title, words: countWords(content) }
}

// ---------- one-click import: Markdown folder / Eljohn JSON / Eljohn backup ZIP ----------

export type ImportRow = { title: string; content: string; kind?: string }

/** Read a folder of .md files — one file becomes one chapter, filename (minus .md) is the title. */
export function readMarkdownFolder(folder: string): ImportRow[] {
  let entries: string[] = []
  try { entries = fs.readdirSync(folder) } catch {
    throw new Error('That folder could not be read. Pick a folder on this computer.')
  }
  const files = entries
    .filter(f => f.toLowerCase().endsWith('.md') && fs.statSync(path.join(folder, f)).isFile())
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  if (files.length === 0) throw new Error('No .md files found in that folder. Pick the folder that contains your chapter files.')
  return files.map(f => ({ title: f.replace(/\.md$/i, ''), content: fs.readFileSync(path.join(folder, f), 'utf8') }))
}

/** Read an Eljohn project JSON export or a backup ZIP into importable rows. */
export function parseImportFile(filePath: string): ImportRow[] {
  let payload: any
  try {
    if (filePath.toLowerCase().endsWith('.zip')) {
      const zip = new AdmZip(filePath)
      const entry = zip.getEntry('dump.json')
      if (!entry) throw new Error('no-dump')
      payload = JSON.parse(entry.getData().toString('utf8'))
    } else {
      payload = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    }
  } catch (err: any) {
    if (err?.message === 'no-dump') throw new Error('That ZIP has no Eljohn project inside (no dump.json). Pick a backup made by Eljohn Manuscript.')
    throw new Error('That file could not be read as an Eljohn project JSON. Pick a JSON exported by Eljohn Manuscript or a backup ZIP.')
  }
  const rows: ImportRow[] = (Array.isArray(payload?.chapters) ? payload.chapters : [])
    .map((c: any) => ({ title: c.title || '', content: c.content_md || c.content || '', kind: c.kind }))
  if (rows.length === 0) throw new Error('That file has no chapters to import.')
  return rows
}

/** Insert rows as chapters at the end of the project. Returns count + total words. */
export function importRows(pid: string, rows: ImportRow[], sourceLabel: string): { count: number; words: number } {
  const db = openProjectDb(pid)
  const start = (db.prepare('SELECT COALESCE(MAX(order_index),-1) m FROM chapters WHERE project_id=?').get(pid) as any).m + 1
  let words = 0
  db.transaction(() => {
    rows.forEach((r, i) => {
      const kind = r.kind === 'front' || r.kind === 'appendix' || r.kind === 'back' ? r.kind : 'chapter'
      const w = countWords(r.content || '')
      words += w
      db.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
        .run(uid(), pid, r.title || `Chapter ${start + i + 1}`, start + i, r.content || '', w, 'draft', nowIso(), nowIso(), kind, '')
    })
  })()
  recordWordHistory(db, pid, 0)
  logActivity(db, pid, `Imported ${rows.length} chapter(s) from ${sourceLabel}`)
  return { count: rows.length, words }
}

// ---------- QA report (fully offline, computed from the project DB) ----------

function plainText(html: string): string {
  return (html || '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!w) return 0
  const groups = w.replace(/e$/, '').match(/[aeiouy]+/g)
  return Math.max(1, groups ? groups.length : 1)
}

export function buildQaReport(pid: string): any {
  const { project, chapters } = getProject(pid)
  const db = openProjectDb(pid)
  const numbers = chapterDisplayNumbers(project, chapters)

  const perChapter = chapters.map((c: any) => {
    const words = c.word_count || 0
    const text = plainText(c.content_md || '')
    const sentences = Math.max(1, (text.match(/[.!?]+(\s|$)/g) || []).length)
    return { id: c.id, title: c.title, status: c.status, kind: c.kind || 'chapter', words, readingMinutes: Math.max(1, Math.round(words / 200)), sentences }
  })
  const totalWords = perChapter.reduce((s: number, c: { words: number }) => s + c.words, 0)

  // reading level: Flesch-Kincaid over the whole book plain text
  const fullText = chapters.map((c: any) => plainText(c.content_md || '')).join(' ')
  const words = fullText.split(/\s+/).filter(Boolean)
  const sentences = Math.max(1, (fullText.match(/[.!?]+(\s|$)/g) || []).length)
  const syl = words.reduce((s: number, w: string) => s + syllables(w), 0)
  const fk = words.length && sentences
    ? 0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59
    : 0

  // repeated phrases: top 4-grams across the book
  const stop = new Set('the a an and or but of to in on at for with by from as is are was were be been it its this that these those i you he she we they not no so if then than'.split(' '))
  const grams = new Map<string, number>()
  for (let i = 0; i + 4 <= words.length; i++) {
    const g = words.slice(i, i + 4)
    if (g.some((w: string) => stop.has(w.replace(/[^a-z']/gi, '').toLowerCase()))) continue
    const key = g.join(' ').toLowerCase()
    grams.set(key, (grams.get(key) || 0) + 1)
  }
  const repeated = Array.from(grams.entries()).filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1]).slice(0, 20).map(([phrase, count]) => ({ phrase, count }))

  const unresolvedComments = (db.prepare('SELECT COUNT(*) n FROM comments WHERE resolved=0').get() as any).n
  const duplicates = findDuplicates(pid)
  const statusCounts: Record<string, number> = {}
  for (const c of perChapter) statusCounts[c.status] = (statusCounts[c.status] || 0) + 1

  // publication readiness score 0-100
  let score = 0
  const checklist: { label: string; pass: boolean }[] = []
  const hasChapters = chapters.length > 0
  const allFinal = hasChapters && chapters.every((c: any) => c.status === 'final')
  const noUnresolved = unresolvedComments === 0
  const noDups = duplicates.length === 0
  const hasMeta = !!(project.title && project.author)
  const hasIsbn = !!project.isbn
  const checks = [
    { label: 'Title and author set', pass: hasMeta, weight: 15 },
    { label: 'Has chapters', pass: hasChapters, weight: 10 },
    { label: 'All chapters final', pass: allFinal, weight: 30 },
    { label: 'No unresolved comments', pass: noUnresolved, weight: 10 },
    { label: 'No duplicate chapters', pass: noDups, weight: 10 },
    { label: 'No repeated over-used phrases (4+ times)', pass: !repeated.some(r => r.count >= 4), weight: 5 },
    { label: 'ISBN recorded', pass: hasIsbn, weight: 10 },
    { label: 'Publishing checklist done', pass: !!(project.check_cover && project.check_title && project.check_chapters && project.check_proofed), weight: 10 },
  ]
  for (const c of checks) { if (c.pass) score += c.weight; checklist.push({ label: c.label, pass: c.pass }) }

  return {
    totalWords,
    readingMinutes: Math.max(1, Math.round(totalWords / 200)),
    readingLevel: Math.round(fk * 10) / 10,
    chapterCount: chapters.length,
    frontMatterCount: chapters.filter((c: any) => c.kind === 'front').length,
    appendixCount: chapters.filter((c: any) => c.kind === 'appendix').length,
    backMatterCount: chapters.filter((c: any) => c.kind === 'back').length,
    statusCounts,
    perChapter,
    repeatedPhrases: repeated,
    unresolvedComments,
    duplicates,
    readinessScore: score,
    readinessChecks: checklist,
    numbers,
  }
}

// ---------- plain-text export (formatting removed, honest) ----------

export function buildTxt(pid: string): string {
  const { project, chapters } = getBook(pid)
  const md = bookToMarkdown(project, chapters)
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, '$1 ($2)')
}
