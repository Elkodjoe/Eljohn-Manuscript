// Phase 0: local storage via localStorage fallback. SQLite (better-sqlite3) is wired in Electron main in Phase 1.
// This keeps the Vite dev server working without native modules, and preserves the same API.
const KEY = 'eljohn-manuscript-v1'
export function loadState(): any { try { return JSON.parse(localStorage.getItem(KEY) || '{"projects":[],"chapters":[]}') } catch { return { projects: [], chapters: [] } } }
export function saveState(s: any) { localStorage.setItem(KEY, JSON.stringify(s)) }
export function countWords(t: string) { return (t || '').trim() ? (t.trim().match(/\S+/g) || []).length : 0 }
