// Functional test for v0.4.3 one-click import: Markdown folder, Eljohn JSON, backup ZIP.
// Run with: ELECTRON_RUN_AS_NODE=1 electron.exe test-v043.cjs  (from electron/)
const path = require('path')
const os = require('os')
const fs = require('fs')

const TEST_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'eljohn-test-'))
os.homedir = () => TEST_ROOT
const ReqModule = require('module')
const origLoad = ReqModule._load
ReqModule._load = function (request, parent, isMain) {
  if (request === 'electron') {
    return { app: { getPath: () => TEST_ROOT, isPackaged: false, whenReady: () => Promise.resolve() } }
  }
  return origLoad.call(this, request, parent, isMain)
}

const { createProject, openProjectDb, closeAllDbs, getProject } = require(path.join(__dirname, '..', 'dist-electron', 'db.js'))
const { readMarkdownFolder, parseImportFile, importRows, createBackup } = require(path.join(__dirname, '..', 'dist-electron', 'exporters.js'))

let failed = 0
function check(name, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''))
  if (!cond) failed++
}
const now = () => new Date().toISOString()

// ---------- Markdown folder import (TWO DIRECTIONS scenario) ----------
const mdDir = path.join(TEST_ROOT, 'two-directions-md')
fs.mkdirSync(mdDir)
// deliberately out of alphabetical order in creation; numeric sort must fix it
const chapterTexts = [
  ['03 - Choices.md', 'Chapter three about choices. '],
  ['01 - The Beginning.md', 'Chapter one text here. '],
  ['10 - The Turn.md', 'Chapter ten text here. '],
  ['02 - Departure.md', 'Chapter two text here. '],
]
// 33 filler chapters + the 4 above = 37 total, like the real book
for (let i = 4; i <= 36; i++) {
  const n = String(i).padStart(2, '0')
  chapterTexts.push([`${n} - Chapter ${i}.md`, `Filler chapter ${i} content. `])
}
for (const [name, text] of chapterTexts) fs.writeFileSync(path.join(mdDir, name), text.repeat(40), 'utf8')

let rows = []
try { rows = readMarkdownFolder(mdDir) } catch (e) { console.log('unexpected throw: ' + e.message) }
check('md folder: 37 chapters found', rows.length === 37, String(rows.length))
check('md folder: sorted by filename (01 first)', rows[0].title === '01 - The Beginning', rows[0].title)
check('md folder: numeric order (02 < 03 < 10)', rows[1].title === '02 - Departure' && rows[2].title === '03 - Choices' && rows.findIndex(r => r.title === '10 - The Turn') > rows.findIndex(r => r.title === '09 - Chapter 9'))
check('md folder: filename minus .md = title', rows[1].title === '02 - Departure')

const A = createProject('Import Target Alpha', 'Tester', '')
const pidA = A.project.id
const res = importRows(pidA, rows, 'two-directions-md')
const after = getProject(pidA)
check('md import: 37 chapters in project', after.chapters.length === 37, String(after.chapters.length))
const expectedWords = rows.reduce((s, r) => s + (r.content.trim().match(/\S+/g) || []).length, 0)
check('md import: word total matches files', res.words === expectedWords, `${res.words} vs ${expectedWords}`)
check('md import: chapter order preserved', after.chapters[0].title === '01 - The Beginning' && after.chapters[36].title === '36 - Chapter 36')

// ---------- plain-language failure: empty folder ----------
const emptyDir = path.join(TEST_ROOT, 'empty-folder')
fs.mkdirSync(emptyDir)
let msg1 = ''
try { readMarkdownFolder(emptyDir) } catch (e) { msg1 = e.message }
check('md folder: empty folder gives plain reason', msg1.includes('No .md files found'), msg1)

// ---------- Eljohn JSON import ----------
const dumpProject = createProject('Dump Source', 'Tester', '')
const pidD = dumpProject.project.id
const dbD = openProjectDb(pidD)
dbD.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
  VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run('d1', pidD, 'Front Piece', 0, '<p>Front text.</p>', 2, 'draft', now(), now(), 'front', '')
dbD.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
  VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run('d2', pidD, 'Body One', 1, '<p>Body text here.</p>', 3, 'draft', now(), now(), 'chapter', '')
const jsonPath = path.join(TEST_ROOT, 'source-project.json')
// import format (what Export Project JSON / the import wizard produces)
fs.writeFileSync(jsonPath, JSON.stringify({ chapters: [
  { title: 'Front Piece', content_md: '<p>Front text.</p>', kind: 'front' },
  { title: 'Body One', content_md: '<p>Body text here.</p>' },
] }))
rows = parseImportFile(jsonPath)
check('json: 2 chapters parsed with kind', rows.length === 2 && rows[0].kind === 'front')
const B = createProject('Import Target Beta', 'Tester', '')
const resB = importRows(B.project.id, rows, 'source-project.json')
const afterB = getProject(B.project.id)
check('json: imported into target project', afterB.chapters.length === 2 && afterB.chapters[0].kind === 'front')
check('json: word count', resB.words === 5, String(resB.words))

// ---------- Eljohn backup ZIP import ----------
const zipPath = createBackup(pidD, 'import-test')
rows = parseImportFile(zipPath)
check('zip: dump.json chapters parsed', rows.length === 2 && rows[0].title === 'Front Piece')

// ---------- plain-language failures ----------
let msg2 = ''
try { parseImportFile(path.join(TEST_ROOT, 'nope.json')) } catch (e) { msg2 = e.message }
check('json: missing file gives plain reason', msg2.includes('could not be read'), msg2)
const badZip = path.join(TEST_ROOT, 'bad.zip')
fs.writeFileSync(badZip, Buffer.from('PK-not-a-real-zip'))
let msg3 = ''
try { parseImportFile(badZip) } catch (e) { msg3 = e.message }
check('zip: non-Eljohn ZIP gives plain reason', msg3.includes('could not be read') || msg3.includes('no Eljohn project'), msg3)

// ---------- append behaviour: import into a project that already has chapters ----------
const resAppend = importRows(B.project.id, [{ title: 'Extra', content: 'One two three.' }], 'manual')
check('append: adds after existing chapters', getProject(B.project.id).chapters.length === 3 && resAppend.count === 1)

closeAllDbs()
try { fs.rmSync(TEST_ROOT, { recursive: true, force: true }) } catch { /* windows lock */ }
console.log(failed === 0 ? '\nALL v0.4.3 IMPORT TESTS PASSED' : `\n${failed} TEST(S) FAILED`)
process.exit(failed === 0 ? 0 : 1)
