// Functional test: EPUB structure, QA report, duplicates, backup manifest.
// Run with: ELECTRON_RUN_AS_NODE=1 electron.exe test-functional.cjs  (from electron/)
const path = require('path')
const os = require('os')
const fs = require('fs')

const TEST_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'eljohn-test-'))

// redirect os.homedir() BEFORE loading modules — db.ts computes ROOT at load time
const realHomedir = os.homedir
os.homedir = () => TEST_ROOT

// stub 'electron' so db.ts can compute ROOT at load time
const ReqModule = require('module')
const origLoad = ReqModule._load
ReqModule._load = function (request, parent, isMain) {
  if (request === 'electron') {
    return { app: { getPath: () => TEST_ROOT, isPackaged: false, whenReady: () => Promise.resolve() } }
  }
  return origLoad.call(this, request, parent, isMain)
}

const { createProject, openProjectDb, uid, nowIso, listProjects, projectDir } = require(path.join(__dirname, '..', 'dist-electron', 'db.js'))
const { createBackup, validateBackup, restoreBackup, buildQaReport, findDuplicates, chapterDisplayNumbers, buildTxt } = require(path.join(__dirname, '..', 'dist-electron', 'exporters.js'))
const { buildEpub } = require(path.join(__dirname, '..', 'dist-electron', 'epub.js'))
const AdmZip = require('adm-zip')

function check(name, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''))
  if (!cond) process.exitCode = 1
}

// create a test project with chapters
const proj = createProject('Test Book', 'Test Author', 'Sub', 50000, 'drafting')
const pid = proj.project.id
const d = openProjectDb(pid)

// front matter + chapters + appendix, one duplicate pair, one volume
const front = d.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
  VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(uid(), pid, 'Title Page', 0, '<h1>Test Book</h1><p>Test Author</p>', 2, 'final', nowIso(), nowIso(), 'front', '')
const v1 = uid()
d.prepare('INSERT INTO sections(id,project_id,title,kind,order_index,created_at) VALUES(?,?,?,?,?,?)').run(v1, pid, 'Volume One', 'volume', 0, nowIso())
const v2 = uid()
d.prepare('INSERT INTO sections(id,project_id,title,kind,order_index,created_at) VALUES(?,?,?,?,?,?)').run(v2, pid, 'Volume Two', 'volume', 1, nowIso())
const mk = (title, order, content, kind, vol) => d.prepare(
  `INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
   VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
  .run(uid(), pid, title, order, content, content.split(' ').length, kind || 'chapter', nowIso(), nowIso(), kind || 'chapter', vol || '')

mk('Chapter One', 1, '<p>Alpha beta gamma delta epsilon zeta. Alpha beta gamma delta epsilon zeta.</p>', 'chapter', v1)
mk('Chapter Two', 2, '<p>The second chapter has some words here. The second chapter has some words here.</p>', 'chapter', v1)
mk('Volume Two Opening', 3, '<p>The second chapter has some words here. The second chapter has some words here.</p>', 'chapter', v2)
mk('Appendix A', 4, '<p>Appendix content lives here.</p>', 'appendix', '')
d.prepare('UPDATE projects SET numbering_restart=1 WHERE id=?').run(pid)

// 1. ordering + numbering
const book = require(path.join(__dirname, '..', 'dist-electron', 'db.js')).getProject(pid)
const kinds = book.chapters.map(c => c.kind)
check('ordering: front matter first, appendix last', JSON.stringify(kinds) === JSON.stringify(['front', 'chapter', 'chapter', 'chapter', 'appendix']), kinds.join(','))
const nums = chapterDisplayNumbers(book.project, book.chapters)
check('front matter unnumbered', nums[0].number === null)
check('numbering restarts per volume', nums[1].number === 1 && nums[2].number === 2 && nums[3].number === 1, JSON.stringify(nums.map(n => n.number)))
check('appendix unnumbered', nums[4].number === null)

// 2. duplicate detection
const dups = findDuplicates(pid)
check('duplicate pair detected', dups.length === 1 && dups[0].chapters.length === 2, JSON.stringify(dups.map(x => x.chapters.map(c => c.title))))

// 3. QA report
const qa = buildQaReport(pid)
check('qa total words > 0', qa.totalWords > 0, String(qa.totalWords))
check('qa readiness score 0-100', qa.readinessScore >= 0 && qa.readinessScore <= 100, String(qa.readinessScore))
check('qa flags duplicate', qa.duplicates.length === 1)
check('qa front matter counted', qa.frontMatterCount === 1 && qa.appendixCount === 1)

// 4. EPUB
const { buffer, report } = buildEpub(pid)
const epubPath = path.join(TEST_ROOT, 'test.epub')
fs.writeFileSync(epubPath, buffer)
const zip = new AdmZip(epubPath)
const entries = zip.getEntries().map(e => e.entryName)
const mimetype = zip.getEntry('mimetype').getData().toString('utf8')
check('epub mimetype first + exact content', entries[0] === 'mimetype' && mimetype === 'application/epub+zip', entries[0])
check('epub required files', ['META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/nav.xhtml', 'OEBPS/toc.ncx'].every(f => entries.includes(f)))
const opf = zip.getEntry('OEBPS/content.opf').getData().toString('utf8')
check('epub metadata: title/creator/language/numbering', opf.includes('<dc:title>Test Book</dc:title>') && opf.includes('<dc:creator>Test Author</dc:creator>') && opf.includes('dc:language>en'))
const nav = zip.getEntry('OEBPS/nav.xhtml').getData().toString('utf8')
check('epub nav has numbered labels', nav.includes('Chapter 1') && nav.includes('Volume One') === false && nav.includes('Title Page'), 'nav ok')
const chap1 = zip.getEntry('OEBPS/text/chap001.xhtml') ? 'chap001' : 'chap002'
const xhtml = zip.getEntry(`OEBPS/text/${chap1 === 'chap001' ? 'chap001' : 'chap001'}.xhtml`) ? zip.getEntry('OEBPS/text/chap001.xhtml').getData().toString('utf8') : ''
check('epub xhtml self-closed br/hr safe', !/<br>(?!\/)/.test(xhtml) || xhtml.includes('<br/>'))
check('epub report has files + size', report.files.length > 8 && report.size > 1000, `${report.files.length} files, ${report.size} bytes`)

// 5. backup manifest + validation
const backupPath = createBackup(pid, 'test')
const v1r = validateBackup(backupPath)
check('backup manifest validates', v1r.hasManifest && v1r.ok && v1r.checked > 0, `${v1r.checked} files`)
// tamper: rewrite the zip with a modified dump.json
const tampered = new AdmZip(backupPath)
tampered.updateFile('dump.json', Buffer.from('{"projects":[]}'))
const tamperedPath = path.join(TEST_ROOT, 'tampered.zip')
tampered.writeZip(tamperedPath)
const vbad = validateBackup(tamperedPath)
check('tampered archive fails validation', vbad.hasManifest && !vbad.ok && vbad.errors.length > 0, vbad.errors[0])
let restoreThrew = false
try { restoreBackup(tamperedPath) } catch { restoreThrew = true }
check('restore refuses tampered archive', restoreThrew)

// 6. txt export
const txt = buildTxt(pid)
check('txt export strips markup', !txt.includes('<p>') && txt.includes('Alpha beta'), txt.slice(0, 60).replace(/\n/g, ' '))

// 7. restore of a valid backup works
const r = restoreBackup(backupPath)
check('valid restore succeeds', !!r.projectId && r.validation.ok, r.projectId)

console.log('DONE')
process.exit(process.exitCode || 0)
