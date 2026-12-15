// EPUB 3 export. Builds a spec-correct ZIP (mimetype first, STORED) by hand so
// the package validates. Content: XHTML chapters, nav + NCX, CSS, data-URI
// images extracted into the archive. Fully offline.
import { parse, HTMLElement as PElement, Node as PNode } from 'node-html-parser'
import { getProject } from './db'
import { isStoredHtml, stripInlineMd, chapterDisplayNumbers } from './exporters'
import crypto from 'crypto'

// ---------- minimal STORED zip writer ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function dosDateTime(d: Date): { time: number; date: number } {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  return { time, date }
}

type ZipEntry = { name: string; data: Buffer }

function buildStoredZip(entries: ZipEntry[]): Buffer {
  const now = dosDateTime(new Date())
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8')
    const crc = crc32(e.data)
    const local = Buffer.alloc(30 + nameBuf.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // UTF-8 names
    local.writeUInt16LE(0, 8) // STORED
    local.writeUInt16LE(now.time, 10)
    local.writeUInt16LE(now.date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(e.data.length, 18)
    local.writeUInt32LE(e.data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    nameBuf.copy(local, 30)
    locals.push(local, e.data)

    const central = Buffer.alloc(46 + nameBuf.length)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(now.time, 12)
    central.writeUInt16LE(now.date, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(e.data.length, 20)
    central.writeUInt32LE(e.data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(0, 38) // external attrs
    central.writeUInt32LE(offset, 42) // local header offset
    nameBuf.copy(central, 46)
    centrals.push(central)
    offset += local.length + e.data.length
  }
  const cdSize = centrals.reduce((s, b) => s + b.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(cdSize, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...centrals, eocd])
}

// ---------- HTML → XHTML ----------

const VOID = new Set(['br', 'hr', 'img', 'meta', 'link', 'input', 'col', 'area', 'base', 'embed', 'source', 'track', 'wbr'])

function escXml(s: string): string {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function serializeXhtml(el: PNode, images: Map<string, string>): string {
  if (el.nodeType === 3) return escXml((el as any).rawText || '')
  if (el.nodeType !== 1) return ''
  const e = el as PElement
  const tag = (e.tagName || 'span').toLowerCase()
  if (tag === 'script' || tag === 'style') return ''
  const attrs: string[] = []
  for (const [k, v] of Object.entries(e.attributes || {})) {
    if (k.startsWith('on')) continue
    let val = v || ''
    if ((tag === 'img' || tag === 'image') && (k === 'src' || k === 'xlink:href') && val.startsWith('data:image/')) {
      const key = val
      if (!images.has(key)) {
        const m = /^data:image\/(png|jpeg|jpg|gif);base64,(.+)$/.exec(val)
        if (m) images.set(key, `img-${images.size + 1}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`)
      }
      const name = images.get(key)
      if (name) val = `../images/${name}`
    }
    attrs.push(`${k}="${escXml(val)}"`)
  }
  const open = attrs.length ? `<${tag} ${attrs.join(' ')}>` : `<${tag}>`
  if (VOID.has(tag)) return open.replace(/>$/, '/>')
  let inner = ''
  for (const child of e.childNodes) inner += serializeXhtml(child, images)
  return `${open}${inner}</${tag}>`
}

function chapterToXhtml(title: string, content: string, images: Map<string, string>): string {
  const inner = isStoredHtml(content) ? serializeXhtml(parse(content), images) : `<p>${escXml(stripInlineMd(content || ''))}</p>`
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>${escXml(title)}</title><link rel="stylesheet" type="text/css" href="../style.css"/></head>
<body>
<h1>${escXml(title)}</h1>
${inner}
</body>
</html>`
}

function frontMatterXhtml(title: string, lines: string[]): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${escXml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body class="front">
${lines.map(l => `<p>${escXml(l)}</p>`).join('\n')}
</body>
</html>`
}

// ---------- EPUB builder ----------

export type EpubReport = {
  warnings: string[]
  files: string[]
  chapterCount: number
  imageCount: number
  size: number
}

export function buildEpub(pid: string): { buffer: Buffer; report: EpubReport } {
  const { project, chapters } = getProject(pid)
  const warnings: string[] = []
  if (!project.isbn) warnings.push('No ISBN set — using a URN identifier instead. Add the ISBN in Publish > Metadata for distribution.')
  if (!project.author) warnings.push('No author set — the epub:creator metadata is empty.')

  const uuid = crypto.randomUUID()
  const lang = project.language || 'en'
  const title = project.title || 'Untitled'

  const images = new Map<string, string>()
  const entries: ZipEntry[] = []
  const manifestItems: string[] = []
  const spineItems: string[] = []
  const navList: string[] = []
  const ncxPoints: string[] = []

  entries.push({ name: 'mimetype', data: Buffer.from('application/epub+zip', 'utf8') })
  entries.push({
    name: 'META-INF/container.xml',
    data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`, 'utf8'),
  })

  // front matter pages
  const front = chapters.filter((c: any) => c.kind === 'front')
  if (!front.length) {
    entries.push({
      name: 'OEBPS/text/title.xhtml',
      data: Buffer.from(frontMatterXhtml(title, [title, project.subtitle || '', project.author || '', project.isbn ? `ISBN ${project.isbn}` : '', project.copyright || ''].filter(Boolean)), 'utf8'),
    })
    manifestItems.push('<item id="title" href="text/title.xhtml" media-type="application/xhtml+xml"/>')
    spineItems.push('<itemref idref="title" linear="yes"/>')
    navList.push(`<li><a href="text/title.xhtml">${escXml(title)}</a></li>`)
    ncxPoints.push(`<navPoint id="np-title" playOrder="1"><navLabel><text>${escXml(title)}</text></navLabel><content src="text/title.xhtml"/></navPoint>`)
  }

  const numbers = chapterDisplayNumbers(project, chapters)
  let chapIdx = 0
  for (const c of chapters) {
    chapIdx++
    const id = `chap${String(chapIdx).padStart(3, '0')}`
    const num = numbers.find(n => n.id === c.id)
    const navLabel = num && num.number ? `${num.label} — ${c.title}` : c.title
    const html = chapterToXhtml(c.title, c.content_md || '', images)
    entries.push({ name: `OEBPS/text/${id}.xhtml`, data: Buffer.from(html, 'utf8') })
    manifestItems.push(`<item id="${id}" href="text/${id}.xhtml" media-type="application/xhtml+xml"/>`)
    spineItems.push(`<itemref idref="${id}" linear="yes"/>`)
    navList.push(`<li><a href="text/${id}.xhtml">${escXml(navLabel)}</a></li>`)
    ncxPoints.push(`<navPoint id="np-${id}" playOrder="${chapIdx + 1}"><navLabel><text>${escXml(navLabel)}</text></navLabel><content src="text/${id}.xhtml"/></navPoint>`)
  }

  let imgIdx = 0
  for (const [, name] of images) {
    const m = /^data:image\/(png|jpeg|jpg|gif);base64,(.+)$/.exec(Array.from(images.keys())[imgIdx])!
    entries.push({ name: `OEBPS/images/${name}`, data: Buffer.from(m[2], 'base64') })
    manifestItems.push(`<item id="img${imgIdx + 1}" href="images/${name}" media-type="image/${m[1] === 'jpg' ? 'jpeg' : m[1]}"/>`)
    imgIdx++
  }

  entries.push({
    name: 'OEBPS/style.css',
    data: Buffer.from(`body { font-family: Georgia, serif; line-height: 1.5; margin: 1em }
h1 { font-size: 1.5em; margin: 1.5em 0 0.8em }
h2 { font-size: 1.2em } h3 { font-size: 1.1em }
p { text-align: justify; margin: 0 0 0.6em }
blockquote { margin: 0.6em 0 0.6em 1.5em; font-style: italic }
pre { background: #f2f2f2; padding: 0.5em; font-family: monospace; font-size: 0.85em }
table { border-collapse: collapse } td, th { border: 1px solid #999; padding: 4px 6px }
body.front { text-align: center; margin-top: 30% }
body.front p { text-align: center }
img { max-width: 100% }`, 'utf8'),
  })
  manifestItems.push('<item id="css" href="style.css" media-type="text/css"/>')

  entries.push({
    name: 'OEBPS/nav.xhtml',
    data: Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Contents</title></head>
<body>
<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>
${navList.join('\n')}
</ol></nav>
</body>
</html>`, 'utf8'),
  })
  manifestItems.push('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>')

  entries.push({
    name: 'OEBPS/toc.ncx',
    data: Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${project.isbn ? 'urn:isbn:' + escXml(project.isbn) : 'urn:uuid:' + uuid}"/></head>
<docTitle><text>${escXml(title)}</text></docTitle>
<navMap>
${ncxPoints.join('\n')}
</navMap>
</ncx>`, 'utf8'),
  })
  manifestItems.push('<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>')

  const identifier = project.isbn ? `urn:isbn:${project.isbn}` : `urn:uuid:${uuid}`
  entries.push({
    name: 'OEBPS/content.opf',
    data: Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${escXml(lang)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:identifier id="bookid">${escXml(identifier)}</dc:identifier>
  <dc:title>${escXml(title)}</dc:title>
  ${project.author ? `<dc:creator>${escXml(project.author)}</dc:creator>` : ''}
  <dc:language>${escXml(lang)}</dc:language>
  ${project.copyright ? `<dc:rights>${escXml(project.copyright)}</dc:rights>` : ''}
  <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
</metadata>
<manifest>
${manifestItems.join('\n')}
</manifest>
<spine toc="ncx">
${spineItems.join('\n')}
</spine>
</package>`, 'utf8'),
  })

  // structural validation: required entries present, mimetype first
  const required = ['mimetype', 'META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/nav.xhtml', 'OEBPS/toc.ncx']
  for (const r of required) {
    if (!entries.some(e => e.name === r)) warnings.push('internal error — missing required file ' + r)
  }

  const buffer = buildStoredZip(entries)
  return {
    buffer,
    report: {
      warnings,
      files: entries.map(e => e.name),
      chapterCount: chapters.length,
      imageCount: images.size,
      size: buffer.length,
    },
  }
}
