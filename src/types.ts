export type Project = { id: string; title: string; author: string; subtitle?: string; created_at: string; updated_at: string; current_stage: string; word_goal: number }
export type Chapter = { id: string; project_id: string; title: string; order_index: number; content_md: string; word_count: number; status: string; created_at: string; updated_at: string }
declare global { interface Window { eljohn?: { openFolder: () => Promise<string|null>; version: () => Promise<string> } } }
export {}
