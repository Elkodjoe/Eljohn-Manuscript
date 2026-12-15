export type Project = {
  id: string; title: string; author: string; subtitle: string | null;
  created_at: string; updated_at: string; current_stage: string; word_goal: number;
  isbn: string; copyright: string; daily_goal: number;
  check_cover: number; check_title: number; check_chapters: number; check_proofed: number;
  page_settings?: string;
  folder?: string;
}
export type Chapter = {
  id: string; project_id: string; title: string; order_index: number;
  content_md: string; word_count: number; status: string; created_at: string; updated_at: string;
  kind?: string; volume_id?: string;
}
export type Section = { id: string; project_id: string; title: string; kind: string; order_index: number; created_at: string }
export type QaReport = {
  totalWords: number; readingMinutes: number; readingLevel: number;
  chapterCount: number; frontMatterCount: number; appendixCount: number; backMatterCount?: number;
  statusCounts: Record<string, number>;
  perChapter: { id: string; title: string; status: string; kind: string; words: number; readingMinutes: number; sentences: number }[];
  repeatedPhrases: { phrase: string; count: number }[];
  unresolvedComments: number;
  duplicates: { hash: string; chapters: { id: string; title: string; words: number }[] }[];
  readinessScore: number;
  readinessChecks: { label: string; pass: boolean }[];
  numbers: { id: string; number: number | null; label: string }[];
}
export type HealthReport = {
  emptyChapters: { id: string; title: string; kind: string }[];
  outOfOrder: { id: string; title: string }[];
  duplicates: { hash: string; chapters: { id: string; title: string; words: number }[] }[];
  numberingGaps: number[];
  totals: { chapters: number; words: number; front: number; appendix: number; back: number; numbered: number };
  checkedAt: string;
}
export type RestoreLookup = { matched: boolean; title?: string; words?: number; candidates?: { index: number; title: string; words: number }[]; targetTitle?: string }
export type BackupValidation = { ok: boolean; checked: number; errors: string[]; hasManifest: boolean }
export type Version = { id: string; chapter_id: string; content_md: string; created_at: string; label: string }
export type ResearchNote = { id: string; project_id: string; title: string; content: string; source: string; tags: string; linked_chapter: string | null; created_at: string }
export type GlossaryTerm = { id: string; project_id: string; term: string; definition: string }
export type Comment = { id: string; chapter_id: string; text: string; anchor_text: string; resolved: number; created_at: string }
export type TrackedChange = { id: string; chapter_id: string; old_text: string; new_text: string; status: string; created_at: string }
export type Activity = { id: string; project_id: string; action: string; created_at: string }
export type BackupInfo = { file: string; path: string; size: number; created: string }
export type ExportInfo = { file: string; path: string; size: number; created: string }
export type SearchResult = {
  chapters: { id: string; title: string; order_index: number }[];
  research: { id: string; title: string; tags: string }[];
  glossary: { id: string; term: string }[];
  matches: { chapter_id: string; chapter: string; snippet: string }[];
}

export const CHAPTER_STATUSES = ['draft', 'in-review', 'revised', 'final'] as const
export const PROJECT_STAGES = ['planning', 'drafting', 'editing', 'proofing', 'publishing', 'done'] as const

declare global {
  interface Window {
    eljohn?: {
      invoke: (channel: string, ...args: any[]) => Promise<any>
      openFolder: () => Promise<string | null>
      version: () => Promise<string>
    }
  }
}
