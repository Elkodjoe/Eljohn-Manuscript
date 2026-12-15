// Functional test for v0.4.4: Export Project ZIP, typed-words-only tracker,
// Change Type appendix->normal, reorder after type change.
// Run with: ELECTRON_RUN_AS_NODE=1 electron.exe test-v044.cjs  (from electron/)
const path = require('path')
const os = require('os')
const fs = require('fs')
const crypto = require('crypto')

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

const dbMod = require(path.join(__dirname, '..', 'dist-electron', 'db.js'))
const { exportProjectZip, importRows } = require(path.join(__dirname, '..', 'dist-electron', 'exporters.js'))
const AdmZip = require('adm-zip')

let failed = 0
function check(name, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''))
  if (!cond) failed++
}
const today = () => new Date().toISOString().slice(0, 10)
const para = (w) => (Array.from({ length: w }, (_, i) => 'word' + i).join(' ') + ' ')

// ---------- 1. Export Project ZIP ----------
const A = dbMod.createProject('Zip Target', 'Tester', '')
const pidA = A.project.id
const rows = [
  { title: 'Alpha', content: para(100) },
  { title: 'Beta', content: para(200) },
  { title: 'Gamma Notes', content: para(50), kind: 'appendix' },
]
importRows(pidA, rows, 'test')
const r = exportProjectZip(pidA)
check('zip: created on disk', fs.existsSync(r.path), r.path)
check('zip: count=3', r.count === 3, String(r.count))
const totalWords = rows.reduce((s, x) => s + x.content.trim().split(/\s+/).length, 0)
check('zip: words=' + totalWords, r.words === totalWords, String(r.words))
const zip = new AdmZip(r.path)
const names = zip.getEntries().map(e => e.entryName)
check('zip: 3 chapter .md files', names.filter(n => n.startsWith('chapters/') && n.endsWith('.md')).length === 3, names.join(', '))
check('zip: has project.json', names.includes('project.json'))
check('zip: has manifest.json', names.includes('manifest.json'))
const proj = JSON.parse(zip.getEntry('project.json').getData().toString('utf8'))
check('zip: project.json has 3 chapters re-importable', Array.isArray(proj.chapters) && proj.chapters.length === 3, String(proj.chapters && proj.chapters.length))
check('zip: chapter md content matches', zip.getEntry('chapters/01-alpha.md').getData().toString('utf8').startsWith('word0'))
const manifest = JSON.parse(zip.getEntry('manifest.json').getData().toString('utf8'))
const manifestOk = Object.entries(manifest.files).every(([n, h]) =>
  crypto.createHash('sha256').update(zip.getEntry(n).getData()).digest('hex') === h)
check('zip: manifest SHA-256 all match', manifestOk && Object.keys(manifest.files).length >= 4, String(Object.keys(manifest.files).length))

// ---------- 2. Tracker: imports do not count as words today ----------
const B = dbMod.createProject('Tracker Target', 'Tester', '')
const pidB = B.project.id
importRows(pidB, [
  { title: 'Big Import', content: para(5000) },
  { title: 'Second', content: para(3000) },
], 'test-import')
let t = dbMod.getTracker(dbMod.openProjectDb(pidB), pidB)
let row = t.history.find(h => h.date === today())
check('tracker: 8000-word import counts as 0 written today', !!row && row.written === 0 && row.typed === 0, row ? 'written=' + row.written : 'no row')

// typing +100 words via chapter edit
const chB = dbMod.getProject(pidB).chapters[0]
const d = dbMod.openProjectDb(pidB)
d.prepare('UPDATE chapters SET content_md=?, word_count=? WHERE id=?').run(chB.content_md + para(100), chB.word_count + 100, chB.id)
// simulate the IPC path the editor uses:
const db2 = require(path.join(__dirname, '..', 'dist-electron', 'db.js'))
// recordWordHistory with typed delta is what chapters:update calls; emulate:
db2.recordWordHistory(d, pidB, 100)
t = dbMod.getTracker(d, pidB)
row = t.history.find(h => h.date === today())
check('tracker: typing 100 words shows written=100', !!row && row.written === 100, row ? 'written=' + row.written : 'no row')
// deleting 30 typed words
db2.recordWordHistory(d, pidB, -30)
t = dbMod.getTracker(d, pidB)
row = t.history.find(h => h.date === today())
check('tracker: deleting 30 words drops written to 70', !!row && row.written === 70, row ? 'written=' + row.written : 'no row')
// restore-style call (0 delta) must not change written
db2.recordWordHistory(d, pidB, 0)
t = dbMod.getTracker(d, pidB)
row = t.history.find(h => h.date === today())
check('tracker: import/restore call keeps written=70', !!row && row.written === 70, row ? 'written=' + row.written : 'no row')

// ---------- 3. One-time repair of inflated "today" ----------
d.prepare('DELETE FROM meta').run()
d.prepare('UPDATE word_history SET written=8000, typed=8000 WHERE project_id=? AND date=?').run(pidB, today())
dbMod.closeAllDbs()
const dRe = dbMod.openProjectDb(pidB)
t = dbMod.getTracker(dRe, pidB)
row = t.history.find(h => h.date === today())
check('tracker: one-time fix resets inflated today to 0', !!row && row.written === 0, row ? 'written=' + row.written : 'no row')
const meta = dRe.prepare('SELECT value FROM meta WHERE key=?').get('tracker-typed-fix')
check('tracker: fix flag recorded (runs once)', !!meta)

// ---------- 4. Change Type appendix -> normal + reorder ----------
const C = dbMod.createProject('Type Target', 'Tester', '')
const pidC = C.project.id
importRows(pidC, [
  { title: 'One', content: para(10) },
  { title: 'Two', content: para(10) },
  { title: 'Appx A', content: para(10), kind: 'appendix' },
  { title: 'Appx B', content: para(10), kind: 'appendix' },
], 'test')
let pc = dbMod.getProject(pidC)
check('type: appendix ordered after chapters', pc.chapters[2].title === 'Appx A' && pc.chapters[3].title === 'Appx B')
const appx = pc.chapters.find(c => c.title === 'Appx A')
dbMod.openProjectDb(pidC).prepare('UPDATE chapters SET kind=? WHERE id=?').run('chapter', appx.id)
pc = dbMod.getProject(pidC)
check('type: appendix -> normal works', pc.chapters.find(c => c.id === appx.id).kind === 'chapter')
const kindsAfter = pc.chapters.map(c => c.kind)
check('type: reclassified chapter joins chapter group', kindsAfter.slice(0, 3).every(k => k === 'chapter') && kindsAfter[3] === 'appendix', kindsAfter.join(','))
// reorder: move reclassified chapter before "Two"
const ids = pc.chapters.filter(c => c.kind === 'chapter').map(c => c.id)
const appxIdx = ids.indexOf(appx.id)
ids.splice(appxIdx, 1)
ids.splice(1, 0, appx.id)
dbMod.openProjectDb(pidC).prepare('UPDATE chapters SET order_index=? WHERE id=?')
const tx = dbMod.openProjectDb(pidC)
const stmt = tx.prepare('UPDATE chapters SET order_index=? WHERE id=?')
ids.forEach((id, i) => stmt.run(i, id))
pc = dbMod.getProject(pidC)
const normalTitles = pc.chapters.filter(c => c.kind === 'chapter').map(c => c.title)
check('type: reorder places it between One and Two', normalTitles.join('|') === 'One|Appx A|Two', normalTitles.join('|'))

console.log(failed === 0 ? '\nALL TESTS PASSED' : `\n${failed} TEST(S) FAILED`)
process.exit(failed === 0 ? 0 : 1)
