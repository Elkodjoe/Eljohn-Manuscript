// Local-only AI - OFF by default. Never calls the internet.
export function isAiEnabled() { return localStorage.getItem('eljohn-ai-enabled') === '1' }
export function setAiEnabled(v: boolean) { localStorage.setItem('eljohn-ai-enabled', v ? '1' : '0') }
export async function suggestImprovements(_text: string): Promise<string[]> {
  if (!isAiEnabled()) return []
  return ['Local AI not connected. Connect a local model (Ollama) to enable suggestions. No text leaves this machine.']
}
