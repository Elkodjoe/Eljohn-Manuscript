// Functional test for v0.4.2 general tools: health check, empty-chapter recovery,
// duplicate detection with word counts, back-matter kind. Works for ANY project.
// Run with: ELECTRON_RUN_AS_NODE=1 electron.exe test-v042.cjs  (from electron/)
const path = require('path')
const os = require('os')
const fs = require('fs')

const TEST_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'eljohn-test-'))
const realHomedir = os.homedir
os.homedir = () => TEST_ROOT

const ReqModule = require('module')
const origLoad = ReqModule._load
ReqModule._load = function (request, parent, isMain) {
  if (request === 'electron') {
    return { app: { getPath: () => TEST_ROOT, isPackaged: false, whenReady: () => Promise.resolve() } }
  }
  return origLoad.call(this, request, parent, isMain)
}

const { createProject, openProjectDb, closeAllDbs, countWords } = require(path.join(__dirname, '..', 'dist-electron', 'db.js'))
const {
  buildHealthReport, restoreChapterFromBuffer, findDuplicates, chapterDisplayNumbers,
  buildJsonDump, createBackup,
} = require(path.join(__dirname, '..', 'dist-electron', 'exporters.js'))

let failed = 0
function check(name, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''))
  if (!cond) failed++
}

// ---------- Project A: general health + recovery scenarios ----------
const A = createProject('Health Test Alpha', 'Tester', '')
const pidA = A.project.id
const dbA = openProjectDb(pidA)

function addChapter(title, content, kind, orderIndex) {
  const id = 'ch-' + Math.random().toString(36).slice(2, 10)
  dbA.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, pidA, title, orderIndex, content || '', countWords(content || ''), 'draft', now(), now(), kind || 'chapter', '')
  return id
}
function now() { return new Date().toISOString() }

const alphaOne = addChapter('Alpha One', '<p>Alpha one has real content here.</p>', 'chapter', 10)
addChapter('Alpha Two', '<p>Alpha two also has content.</p>', 'chapter', 11)
const emptyOne = addChapter('Empty Chapter', '<p>Empty chapter had text once here.</p>', 'chapter', 12) // has content, emptied below (import-loss scenario)
const alphaCopy = addChapter('Alpha One Copy', '<p>Alpha one has real content here.</p>', 'chapter', 13) // duplicate of Alpha One
const appendixA = addChapter('Appendix A', '<p>Appendix text.</p>', 'appendix', 20)
const epilogue = addChapter('Epilogue', '<p>The end.</p>', 'chapter', 21)

// the import-loss scenario: original JSON had content, the project chapter is now empty
const dump = buildJsonDump(pidA)
dbA.prepare("UPDATE chapters SET content_md='', word_count=0 WHERE id=?").run(emptyOne)

// broken ordering: tie on order_index within the same kind group (import loss symptom)
dbA.prepare('UPDATE chapters SET order_index=10 WHERE id=?').run(alphaCopy)

// ---------- health check (general) ----------
const health = buildHealthReport(pidA)
check('health: flags empty chapter', health.emptyChapters.some(c => c.title === 'Empty Chapter' && c.kind === 'chapter'))
check('health: flags ordering problem (tie)', health.outOfOrder.some(c => c.title === 'Alpha One Copy'), JSON.stringify(health.outOfOrder))
check('health: one duplicate group', health.duplicates.length === 1, JSON.stringify(health.duplicates.map(d => d.chapters.map(c => c.title))))
check('health: duplicates carry word counts', health.duplicates[0] && health.duplicates[0].chapters.every(c => c.words > 0))
check('health: numberingGaps is an array', Array.isArray(health.numberingGaps))
check('health: totals counted', health.totals.chapters === 6 && health.totals.front === 0 && health.totals.appendix === 1)
check('health: totals words', health.totals.words === 21, String(health.totals.words))

// ---------- empty-chapter recovery from JSON dump ----------
const r1 = restoreChapterFromBuffer(pidA, emptyOne, 'project-export.json', Buffer.from(dump, 'utf8'))
check('restore: matched by title from JSON', r1.matched === true && r1.words === 6, JSON.stringify(r1))
const emptyAfter = dbA.prepare('SELECT word_count FROM chapters WHERE id=?').get(emptyOne)
check('restore: word count updated in DB', emptyAfter.word_count === 6)
const ver = dbA.prepare('SELECT label FROM versions WHERE chapter_id=? ORDER BY created_at DESC').all(emptyOne)
check('restore: version kept before overwrite', ver.some(v => v.label.startsWith('Before restore from file')))

// no-title-match path returns candidates for the user to pick from
const noMatch = addChapter('No Match Here', '')
const r2 = restoreChapterFromBuffer(pidA, noMatch, 'project-export.json', Buffer.from(dump, 'utf8'))
check('restore: no match returns candidates', r2.matched === false && Array.isArray(r2.candidates) && r2.candidates.length >= 5)
const r3 = restoreChapterFromBuffer(pidA, noMatch, 'project-export.json', Buffer.from(dump, 'utf8'), 0)
check('restore: pick-by-index works', r3.matched === true && r3.words > 0)

// ---------- empty-chapter recovery from a backup ZIP ----------
const zipSource = addChapter('Zip Source', '<p>Zip source has content.</p>', 'chapter', 30)
const backupPath = createBackup(pidA, 'pre-loss')
const zipBuf = fs.readFileSync(backupPath)
// a chapter that went empty AFTER the backup was taken
const zipTarget = addChapter('Zip Source', '', 'chapter', 31) // same title as the backed-up chapter
const r4 = restoreChapterFromBuffer(pidA, zipTarget, backupPath.split(/[\\/]/).pop(), zipBuf)
check('restore: matched by title from backup ZIP', r4.matched === true && r4.words === 4, JSON.stringify(r4))

// ---------- back matter kind: excluded from numbering, sorted last ----------
dbA.prepare("UPDATE chapters SET kind='back' WHERE id=?").run(epilogue)
const proj = dbA.prepare('SELECT * FROM projects WHERE id=?').get(pidA)
const ordered = dbA.prepare(`SELECT id, title, kind FROM chapters WHERE project_id=?
  ORDER BY CASE kind WHEN 'front' THEN 0 WHEN 'chapter' THEN 1 WHEN 'appendix' THEN 2 ELSE 3 END, order_index`).all(pidA)
check('back matter: sorted after appendices', ordered[ordered.length - 1].title === 'Epilogue')
const numbers = chapterDisplayNumbers(proj, ordered)
check('back matter: excluded from chapter numbering', numbers.find(n => n.id === epilogue)?.number === null)
check('back matter: appendix also unnumbered', numbers.find(n => n.id === appendixA)?.number === null)
check('normal chapter still numbered', typeof numbers.find(n => n.id === alphaOne)?.number === 'number')

// ---------- Project B: proves the tools are not hardcoded to one book ----------
const B = createProject('Health Test Beta', 'Tester', '')
const pidB = B.project.id
const dbB = openProjectDb(pidB)
dbB.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
  VALUES(?,?,?,?,?,?,?,?,?,'chapter','')`).run('ch-beta-1', pidB, 'Beta Chapter', 0, '<p>Beta content.</p>', 2, 'draft', now(), now())
const healthB = buildHealthReport(pidB)
check('project B: independent health check', healthB.totals.chapters === 1 && healthB.totals.words === 2 && healthB.emptyChapters.length === 0)
check('project B: no duplicates', findDuplicates(pidB).length === 0)
// 2 duplicate groups at this point: Alpha One trio, plus the two identical "Zip Source"
// chapters created deliberately by the ZIP-restore scenario above
check('project A duplicates untouched by B', findDuplicates(pidA).length === 2, String(findDuplicates(pidA).length))

closeAllDbs()
try { fs.rmSync(TEST_ROOT, { recursive: true, force: true }) } catch { /* windows lock */ }

console.log(failed === 0 ? '\nALL v0.4.2 TESTS PASSED' : `\n${failed} TEST(S) FAILED`)
process.exit(failed === 0 ? 0 : 1)
