import { app } from 'electron'
import path from 'path'
import fs from 'fs'

// Offline dictionary + thesaurus (WordSet dataset, CC-BY 3.0), loaded lazily.
type SlimDef = [string, string, string[]]
type Dict = Record<string, SlimDef[]>
type Syns = Record<string, string[]>

let dict: Dict | null = null
let syns: Syns | null = null

function dataDir(): string {
  if (app.isPackaged) return path.join(process.resourcesPath, 'eljohn-data')
  return path.join(app.getAppPath(), 'electron', 'resources')
}

function loadDict(): Dict {
  if (!dict) {
    dict = JSON.parse(fs.readFileSync(path.join(dataDir(), 'dictionary-slim.json'), 'utf8')) as Dict
  }
  return dict as Dict
}

function loadSyns(): Syns {
  if (!syns) {
    syns = JSON.parse(fs.readFileSync(path.join(dataDir(), 'synonyms-slim.json'), 'utf8')) as Syns
  }
  return syns as Syns
}

export type LookupResult = {
  found: boolean
  word: string
  defs: { pos: string; def: string; syns: string[] }[]
  synonyms: string[]
}

function normalize(w: string): string {
  return (w || '').trim().toLowerCase().replace(/[^a-z'-]/g, '')
}

export function lookupWord(raw: string): LookupResult {
  const word = normalize(raw)
  if (!word) return { found: false, word: raw, defs: [], synonyms: [] }
  const d = loadDict()
  const s = loadSyns()
  const defs = (d[word] || []).map(([pos, def, syn]) => ({ pos, def, syns: syn || [] }))
  const synonyms = s[word] || []
  return { found: defs.length > 0 || synonyms.length > 0, word, defs, synonyms }
}

export function lookupSynonyms(raw: string): string[] {
  const word = normalize(raw)
  if (!word) return []
  const direct = loadSyns()[word] || []
  if (direct.length) return direct
  const d = loadDict()[word] || []
  const out = new Set<string>()
  for (const [, , syn] of d) for (const s of syn) if (s !== word) out.add(s)
  return Array.from(out).slice(0, 8)
}
