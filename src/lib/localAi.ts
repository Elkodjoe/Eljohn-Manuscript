// Local AI — OFF by default. Ollama-compatible, localhost only.
// Suggestions are returned, never auto-applied. Human approval required.
// No external network calls: only http://127.0.0.1:11434 when the user enables AI.

export type Suggestion = { text: string; accepted: boolean; dismissed: boolean }

const AI_ENABLED_KEY = 'eljohn-ai-enabled'
const AI_MODEL_KEY = 'eljohn-ai-model'

export function isEnabled(): boolean {
  return localStorage.getItem(AI_ENABLED_KEY) === '1'
}

export function setEnabled(on: boolean) {
  localStorage.setItem(AI_ENABLED_KEY, on ? '1' : '0')
}

export function getModel(): string {
  return localStorage.getItem(AI_MODEL_KEY) || ''
}

export function setModel(m: string) {
  localStorage.setItem(AI_MODEL_KEY, m)
}

export async function checkConnection(): Promise<{ connected: boolean; models: string[] }> {
  if (!window.eljohn) return { connected: false, models: [] }
  return window.eljohn.invoke('ai:check')
}

export async function suggestImprovements(text: string): Promise<{ suggestions: Suggestion[]; message: string }> {
  if (!isEnabled()) return { suggestions: [], message: 'Local AI is OFF. Enable it in Settings.' }
  if (!text.trim()) return { suggestions: [], message: '' }
  const r = await window.eljohn!.invoke('ai:suggest', text, getModel())
  if (!r.ok) return { suggestions: [], message: r.message || 'Local AI not connected' }
  return { suggestions: r.suggestions.map((s: string) => ({ text: s, accepted: false, dismissed: false })), message: '' }
}

// Offline rule-based checks — always available, no model needed.
export function proofCheck(text: string): string[] {
  const issues: string[] = []
  if (!text.trim()) return issues
  if (/\s{3,}/.test(text)) issues.push('Multiple consecutive blank/extra spaces found.')
  if (/\b(teh|recieve|seperate|definately|occured|untill)\b/gi.test(text)) issues.push('Possible typos: teh / recieve / seperate / definately / occured / untill.')
  const sentences = text.split(/[.!?]+\s/).filter(s => s.trim())
  for (const s of sentences) {
    const words = s.trim().split(/\s+/)
    if (words.length > 45) issues.push('Very long sentence (' + words.length + ' words): "' + s.trim().slice(0, 60) + '..."')
  }
  if (/(https?:\/\/[^\s]+)/.test(text) && !isEnabled()) issues.push('Contains a URL — verify links before publishing.')
  return issues.slice(0, 10)
}
