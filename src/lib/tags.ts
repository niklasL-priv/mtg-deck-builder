import type { DeckEntry, FormatId } from '../types/deck';

export interface TagTemplate {
  tag: string;
  min: number;
  max: number;
}

/** Richtwerte für Commander (Hinweis, keine Regel). */
export const COMMANDER_TEMPLATES: TagTemplate[] = [
  { tag: 'Ramp', min: 10, max: 12 },
  { tag: 'Draw', min: 10, max: 12 },
  { tag: 'Removal', min: 8, max: 10 },
  { tag: 'Boardwipe', min: 2, max: 4 },
  { tag: 'Wincon', min: 2, max: 5 },
];

export const templatesFor = (format: FormatId): TagTemplate[] => (format === 'commander' ? COMMANDER_TEMPLATES : []);

export interface TagCount {
  tag: string;
  count: number;
}

/** Karten je Tag (Stückzahl); Tags werden ohne Beachtung der Groß-/Kleinschreibung zusammengefasst. */
export function tagCounts(entries: DeckEntry[]): TagCount[] {
  const map = new Map<string, TagCount>();
  for (const e of entries) {
    for (const t of e.tags) {
      const k = t.toLowerCase();
      const cur = map.get(k) ?? { tag: t, count: 0 };
      cur.count += e.qty;
      map.set(k, cur);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export type TemplateStatus = 'below' | 'ok' | 'above';

export function templateStatus(count: number, t: TemplateStatusRange): TemplateStatus {
  return count < t.min ? 'below' : count > t.max ? 'above' : 'ok';
}
type TemplateStatusRange = Pick<TagTemplate, 'min' | 'max'>;

export const countForTag = (counts: TagCount[], tag: string): number =>
  counts.find((c) => c.tag.toLowerCase() === tag.toLowerCase())?.count ?? 0;

/** Karten, die ein Tag (case-insensitiv) tragen, nach Stückzahl. */
export function matchTag(entries: DeckEntry[], tag: string): number {
  return entries.filter((e) => e.tags.some((t) => t.toLowerCase() === tag.toLowerCase())).reduce((n, e) => n + e.qty, 0);
}
