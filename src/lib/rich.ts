// Rich-text engine helpers for the contentEditable editor.
// All functions run in the renderer (DOM available). Storage format is a
// sanitized HTML subset kept in the chapters.content_md column.

import { mdToHtml } from './markdown'

const ALLOWED_TAGS = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'SPAN', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL',
  'SUB', 'SUP', 'BR', 'HR', 'BLOCKQUOTE', 'PRE', 'CODE', 'UL', 'OL', 'LI',
  'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH',
])

const ALLOWED_CLASSES = new Set(['fn', 'img-ph', 'pagebreak', 'caption', 'toc', 'st-title', 'st-caption'])

const ALLOWED_STYLES = new Set([
  'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style',
  'text-decoration', 'text-decoration-line', 'vertical-align', 'text-align', 'line-height',
  'margin-top', 'margin-bottom', 'margin-left', 'text-indent',
])

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  A: new Set(['href']),
  TD: new Set(['colspan', 'rowspan']),
  TH: new Set(['colspan', 'rowspan']),
  SPAN: new Set(['data-fn']),
  SUP: new Set(['data-fn']),
  DIV: new Set(['data-kind']),
}

/** True when stored content is already rich HTML (vs legacy markdown). */
export function isHtml(s: string): boolean {
  const t = (s || '').trim()
  if (!t) return false
  return /^<(p|div|h[1-6]|ul|ol|blockquote|pre|table|span|em|strong)\b/i.test(t)
}

/** Convert legacy markdown (or plain text) to editable HTML. */
export function mdToEditableHtml(md: string, glossaryTerms: string[] = []): string {
  if (isHtml(md)) return sanitizeHtml(md)
  // mdToHtml escapes and builds block structure; wrap stray plain text lines
  let html = mdToHtml(md, glossaryTerms)
  if (!html.trim()) html = '<p><br></p>'
  return sanitizeHtml(html)
}

function filterStyle(s: string): string {
  return (s || '')
    .split(';')
    .map(x => x.trim())
    .filter(Boolean)
    .filter(x => ALLOWED_STYLES.has(x.split(':')[0].trim().toLowerCase()))
    .join('; ')
}

/** Sanitize pasted/loaded HTML down to the editable subset. */
export function sanitizeHtml(html: string): string {
  const tpl = document.createElement('div')
  tpl.innerHTML = html || '<p><br></p>'
  const walk = (node: Node) => {
    const children = Array.from(node.childNodes)
    for (const child of children) {
      if (child.nodeType === Node.TEXT_NODE) continue
      if (child.nodeType !== Node.ELEMENT_NODE) { child.parentNode?.removeChild(child); continue }
      const el = child as HTMLElement
      const tag = el.tagName
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'LINK' || tag === 'META') {
        el.parentNode?.removeChild(el); continue
      }
      if (tag === 'IMG') {
        const ph = document.createElement('div')
        ph.className = 'img-ph'
        const alt = el.getAttribute('alt') || el.getAttribute('src') || 'image'
        ph.textContent = '[Image: ' + alt.slice(0, 80) + ']'
        el.parentNode?.replaceChild(ph, el)
        continue
      }
      if (!ALLOWED_TAGS.has(tag)) {
        // unwrap: move children up
        const parent = el.parentNode!
        while (el.firstChild) parent.insertBefore(el.firstChild, el)
        parent.removeChild(el)
        walk(parent)
        continue
      }
      // filter attributes
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase()
        const allow = ALLOWED_ATTRS[tag]
        if (name === 'class') {
          const keep = attr.value.split(/\s+/).filter(c => ALLOWED_CLASSES.has(c)).join(' ')
          if (keep) el.setAttribute('class', keep); else el.removeAttribute('class')
        } else if (name === 'style') {
          const keep = filterStyle(attr.value)
          if (keep) el.setAttribute('style', keep); else el.removeAttribute('style')
        } else if (allow && allow.has(name)) {
          if (name === 'href' && !/^(https?:|mailto:|#)/i.test(attr.value)) el.removeAttribute('href')
        } else {
          el.removeAttribute(attr.name)
        }
      }
      walk(el)
    }
  }
  walk(tpl)
  return tpl.innerHTML
}

/** Plain text of an HTML fragment, tags stripped, block boundaries as newlines. */
export function htmlToText(html: string): string {
  const d = document.createElement('div')
  d.innerHTML = html || ''
  const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'LI', 'BLOCKQUOTE', 'PRE', 'TR'])
  let out = ''
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) { out += node.textContent || ''; return }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as HTMLElement
    if (el.tagName === 'BR') { out += '\n'; return }
    if (el.classList.contains('pagebreak')) { out += '\n[page break]\n'; return }
    const block = BLOCK.has(el.tagName)
    if (block) out += '\n'
    for (const c of Array.from(node.childNodes)) walk(c)
    if (block) out += '\n'
  }
  for (const c of Array.from(d.childNodes)) walk(c)
  return out.replace(/\n{3,}/g, '\n\n').trim()
}

export function countHtmlWords(html: string): number {
  const t = htmlToText(html)
  const m = t.trim().match(/\S+/g)
  return m ? m.length : 0
}

/** Legacy markdown detection used by exports: strip HTML to markdown-ish text. */
export function htmlToMarkdown(html: string): string {
  const d = document.createElement('div')
  d.innerHTML = html || ''
  const out: string[] = []
  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent || '')
    if (node.nodeType !== Node.ELEMENT_NODE) return ''
    const el = node as HTMLElement
    switch (el.tagName) {
      case 'BR': return '\n'
      case 'B': case 'STRONG': return '**' + children(el) + '**'
      case 'I': case 'EM': return '*' + children(el) + '*'
      case 'U': return '<u>' + children(el) + '</u>'
      case 'S': case 'STRIKE': case 'DEL': return '~~' + children(el) + '~~'
      case 'SUB': return '<sub>' + children(el) + '</sub>'
      case 'SUP': return '<sup>' + children(el) + '</sup>'
      case 'A': return '[' + children(el) + '](' + (el.getAttribute('href') || '') + ')'
      case 'SPAN': {
        const style = el.getAttribute('style') || ''
        let inner = children(el)
        const color = style.match(/color\s*:\s*([^;]+)/i)
        if (color && inner.trim()) inner = `<span style="color:${color[1].trim()}">${inner}</span>`
        return inner
      }
      case 'CODE': return '`' + children(el) + '`'
      default: return children(el)
    }
  }
  const children = (el: HTMLElement): string => Array.from(el.childNodes).map(inline).join('')

  const walkBlock = (node: Element, indent = '') => {
    const el = node as HTMLElement
    switch (el.tagName) {
      case 'H1': out.push('# ' + children(el).trim()); break
      case 'H2': out.push('## ' + children(el).trim()); break
      case 'H3': out.push('### ' + children(el).trim()); break
      case 'BLOCKQUOTE': out.push('> ' + children(el).trim()); break
      case 'PRE': out.push('    ' + (el.textContent || '').trim()); break
      case 'HR': out.push('---'); break
      case 'UL': case 'OL': {
        let i = 1
        for (const li of Array.from(el.children).filter(c => c.tagName === 'LI')) {
          const prefix = el.tagName === 'OL' ? `${i}. ` : '- '
          // nested lists inside li
          const nested = Array.from(li.children).filter(c => c.tagName === 'UL' || c.tagName === 'OL')
          const clone = li.cloneNode(true) as HTMLElement
          clone.querySelectorAll('ul,ol').forEach(n => n.remove())
          out.push(indent + prefix + children(clone).trim().replace(/\n+/g, ' '))
          for (const n of nested) walkBlock(n, indent + '  ')
          i++
        }
        break
      }
      case 'TABLE': {
        const rows = Array.from(el.querySelectorAll('tr'))
        rows.forEach((tr, ri) => {
          const cells = Array.from(tr.children).map(td => children(td as HTMLElement).trim().replace(/\|/g, '\\|'))
          out.push('| ' + cells.join(' | ') + ' |')
          if (ri === 0) out.push('|' + cells.map(() => '---').join('|') + '|')
        })
        break
      }
      case 'DIV': {
        if (el.classList.contains('pagebreak')) { out.push('\n[page break]\n'); break }
        if (el.classList.contains('toc')) break
        if (el.classList.contains('img-ph')) { out.push(el.textContent || ''); break }
        const style = el.getAttribute('style') || ''
        const align = style.match(/text-align\s*:\s*(\w+)/i)
        const inner = children(el).trim()
        if (!inner) break
        if (align && align[1] !== 'left' && inner) out.push(`<div align="${align[1]}">\n${inner}\n</div>`)
        else out.push(inner)
        break
      }
      default: {
        const inner = children(el).trim()
        if (inner) out.push(inner)
      }
    }
  }
  for (const c of Array.from(d.children)) walkBlock(c)
  return out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

// ---------- flat text model for find & replace ----------

export type OffsetMap = { text: string; entries: Array<{ node: Text; start: number; end: number }> }

/** Build a flat text model over the editable root: text content + the Text nodes backing each offset. */
export function buildOffsetMap(root: HTMLElement): OffsetMap {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let text = ''
  const entries: OffsetMap['entries'] = []
  let n: Node | null
  while ((n = walker.nextNode())) {
    const t = n as Text
    const len = t.data.length
    entries.push({ node: t, start: text.length, end: text.length + len })
    text += t.data
  }
  return { text, entries }
}

export function rangeForOffset(_root: HTMLElement, map: OffsetMap, start: number, end: number): Range | null {
  const s = locate(map, start)
  const e = locate(map, end)
  if (!s || !e) return null
  const r = document.createRange()
  try {
    r.setStart(s.node, s.offset)
    r.setEnd(e.node, e.offset)
    return r
  } catch { return null }
}

function locate(map: OffsetMap, offset: number): { node: Text; offset: number } | null {
  for (const e of map.entries) {
    if (offset >= e.start && offset <= e.end) return { node: e.node, offset: offset - e.start }
  }
  return null
}

/** Restore the caret to a flat-text offset inside the editable root. */
export function placeCaretAtOffset(root: HTMLElement, offset: number) {
  const map = buildOffsetMap(root)
  const pos = locate(map, Math.min(offset, map.text.length))
  const sel = window.getSelection()
  if (!pos || !sel) return
  const r = document.createRange()
  try {
    r.setStart(pos.node, pos.offset)
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
  } catch { /* ignore */ }
}

export function caretTextOffset(root: HTMLElement): number {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return 0
  const r = sel.getRangeAt(0)
  const map = buildOffsetMap(root)
  let off = 0
  for (const e of map.entries) {
    if (e.node === r.startContainer) { off = e.start + r.startOffset; break }
    off = e.end
  }
  return off
}

// ---------- formatting commands ----------

function exec(cmd: string, value?: string) {
  document.execCommand('styleWithCSS', false, 'true')
  document.execCommand(cmd, false, value)
}

/** execCommand fontSize only offers 1-7; run it then rewrite font[size] to px spans. */
export function applyFontSize(root: HTMLElement, px: number) {
  exec('fontSize', '7')
  root.querySelectorAll('font[size]').forEach(f => {
    const span = document.createElement('span')
    span.style.fontSize = px + 'px'
    span.innerHTML = f.innerHTML
    f.replaceWith(span)
  })
}

export function applyFontFamily(root: HTMLElement, family: string) {
  exec('fontName', family)
  // styleWithCSS converts fontName to span style in modern Chromium, but be safe:
  root.querySelectorAll('font[face]').forEach(f => {
    const span = document.createElement('span')
    span.style.fontFamily = f.getAttribute('face') || family
    span.innerHTML = f.innerHTML
    f.replaceWith(span)
  })
}

export function applyForeColor(color: string) { exec('foreColor', color) }
export function applyHiliteColor(color: string) { exec('hiliteColor', color) }
export function applyInline(cmd: string) { exec(cmd) }

export const BLOCK_SELECTOR = 'p, div:not(.img-ph):not(.pagebreak):not(.toc), h1, h2, h3, blockquote, pre, li'

/** All block elements that intersect the current selection. */
export function selectedBlocks(root: HTMLElement): HTMLElement[] {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return []
  const r = sel.getRangeAt(0)
  const blocks = Array.from(root.querySelectorAll(BLOCK_SELECTOR)) as HTMLElement[]
  return blocks.filter(b => r.intersectsNode(b))
}

function styleBlock(blocks: HTMLElement[], fn: (el: HTMLElement, first: boolean, last: boolean) => void) {
  blocks.forEach((b, i) => fn(b, i === 0, i === blocks.length - 1))
}

export function setLineSpacing(blocks: HTMLElement[], value: string) {
  styleBlock(blocks, b => { b.style.lineHeight = value })
}

export function setParagraphSpacing(blocks: HTMLElement[], before: string, after: string) {
  styleBlock(blocks, b => {
    if (before) b.style.marginTop = before
    if (after) b.style.marginBottom = after
  })
}

export function setFirstLineIndent(blocks: HTMLElement[], on: boolean) {
  styleBlock(blocks, b => { b.style.textIndent = on ? '0.5in' : '' })
}

export function changeIndent(blocks: HTMLElement[], delta: number) {
  styleBlock(blocks, b => {
    const cur = parseFloat(b.style.marginLeft || '0')
    const next = Math.max(0, cur + delta * 24)
    b.style.marginLeft = next ? next + 'px' : ''
  })
}

/** Remove inline formatting from the selection and inline styles on selected blocks. */
export function clearAllFormatting(root: HTMLElement) {
  exec('removeFormat')
  exec('unlink')
  for (const b of selectedBlocks(root)) {
    b.style.lineHeight = ''
    b.style.marginTop = ''
    b.style.marginBottom = ''
    b.style.marginLeft = ''
    b.style.textIndent = ''
    b.style.textAlign = ''
    b.classList.remove('st-title', 'st-caption')
    if (!b.getAttribute('style')) b.removeAttribute('style')
  }
  root.querySelectorAll('font[size], font[face]').forEach(f => {
    const span = document.createElement('span')
    span.innerHTML = f.innerHTML
    f.replaceWith(span)
  })
}

/** Apply a Word-style paragraph style to the selected blocks. */
export function applyBlockStyle(root: HTMLElement, style: 'normal' | 'title' | 'h1' | 'h2' | 'h3' | 'quote' | 'caption' | 'code') {
  const map: Record<string, string> = { normal: 'p', h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote', code: 'pre' }
  if (style === 'title' || style === 'caption') {
    // block format to p, then tag with a class
    exec('formatBlock', '<p>')
    for (const b of selectedBlocks(root)) {
      b.classList.remove('st-title', 'st-caption')
      b.classList.add(style === 'title' ? 'st-title' : 'st-caption')
      if (style === 'title') { b.style.textAlign = 'center' } else { b.style.textAlign = '' }
    }
    return
  }
  for (const b of selectedBlocks(root)) b.classList.remove('st-title', 'st-caption')
  exec('formatBlock', '<' + map[style] + '>')
}

/** Current block style of the caret, for the styles dropdown. */
export function currentBlockStyle(root: HTMLElement): string {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return 'normal'
  let el = sel.getRangeAt(0).startContainer as HTMLElement
  if (el.nodeType === Node.TEXT_NODE) el = el.parentElement as HTMLElement
  while (el && el !== root) {
    const tag = el.tagName
    if (el.classList.contains('st-title')) return 'title'
    if (el.classList.contains('st-caption')) return 'caption'
    if (tag === 'H1') return 'h1'
    if (tag === 'H2') return 'h2'
    if (tag === 'H3') return 'h3'
    if (tag === 'BLOCKQUOTE') return 'quote'
    if (tag === 'PRE') return 'code'
    el = el.parentElement as HTMLElement
  }
  return 'normal'
}

/** Renumber footnote markers in document order; returns the new total. */
export function renumberFootnotes(root: HTMLElement): number {
  const fns = root.querySelectorAll('sup.fn')
  fns.forEach((s, i) => { s.textContent = '[' + (i + 1) + ']' })
  return fns.length
}

/** Build a TOC element from the current headings. */
export function buildTocHtml(root: HTMLElement): string {
  const heads = Array.from(root.querySelectorAll('h1, h2'))
  const items = heads.map(h => {
    const lvl = h.tagName === 'H1' ? 1 : 2
    return `<div class="toc-l${lvl}" style="margin-left:${lvl === 1 ? 0 : 18}px">${escapeHtml(h.textContent || '')}</div>`
  })
  return '<div class="toc"><h3 style="text-align:left;margin:0 0 8px">Table of Contents</h3>' +
    (items.length ? items.join('') : '<div class="toc-l1">No headings yet</div>') + '</div>'
}

export function escapeHtml(s: string): string {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Insert raw HTML at the caret (sanitized), used by tables, page breaks, etc. */
export function insertHtmlAtCaret(root: HTMLElement, html: string) {
  root.focus()
  const clean = sanitizeHtml(html)
  const ok = document.execCommand('insertHTML', false, clean)
  if (!ok) {
    // fallback: append at end
    root.insertAdjacentHTML('beforeend', clean)
  }
}

export function makeTable(rows: number, cols: number): string {
  const cell = '<td style="border:1px solid #999; padding:4px 8px"><br></td>'
  const row = '<tr>' + cell.repeat(cols) + '</tr>'
  return `<table style="border-collapse:collapse">${row.repeat(rows)}</table><p><br></p>`
}

// ---------- page settings ----------

export type PageSettings = {
  pageSize: 'A4' | 'Letter' | 'Legal' | 'A5' | 'Custom'
  customW: number  // inches
  customH: number
  orientation: 'portrait' | 'landscape'
  margins: { top: number; bottom: number; left: number; right: number } // inches
  columns: 1 | 2 | 3
  headerText: string
  footerText: string
  pageNumber: 'none' | 'top-center' | 'top-right' | 'bottom-center' | 'bottom-right'
  differentFirstPage: boolean
  headerDistance: number // inches
  footerDistance: number
  pageColor: 'white' | 'cream' | 'lightgrey'
  defaultFont: string
  defaultSize: number
  lineNumbers: boolean
  exportBackground: boolean
}

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  pageSize: 'A4', customW: 8.27, customH: 11.69,
  orientation: 'portrait',
  margins: { top: 1, bottom: 1, left: 1, right: 1 },
  columns: 1,
  headerText: '', footerText: '',
  pageNumber: 'bottom-center',
  differentFirstPage: false,
  headerDistance: 0.5, footerDistance: 0.5,
  pageColor: 'white',
  defaultFont: 'Georgia', defaultSize: 12,
  lineNumbers: false,
  exportBackground: false,
}

export function parsePageSettings(raw: unknown): PageSettings {
  if (!raw) return { ...DEFAULT_PAGE_SETTINGS }
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw
    return { ...DEFAULT_PAGE_SETTINGS, ...obj, margins: { ...DEFAULT_PAGE_SETTINGS.margins, ...(obj.margins || {}) } }
  } catch { return { ...DEFAULT_PAGE_SETTINGS } }
}

export const PAGE_SIZES_IN: Record<string, [number, number]> = {
  A4: [8.27, 11.69],
  Letter: [8.5, 11],
  Legal: [8.5, 14],
  A5: [5.83, 8.27],
}

export function pageDimensionsIn(s: PageSettings): [number, number] {
  const [w, h] = s.pageSize === 'Custom' ? [s.customW, s.customH] : PAGE_SIZES_IN[s.pageSize]
  return s.orientation === 'landscape' ? [Math.max(w, h), Math.min(w, h)] : [Math.min(w, h), Math.max(w, h)]
}
