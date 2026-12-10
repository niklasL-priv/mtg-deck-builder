import type { DeckEntry } from '../types/deck';
import type { ColorSymbol } from '../types/scryfall';
import { frontTypeLine, manaCost } from './cardUtils';

export type TypeGroup =
  | 'creature' | 'instant' | 'sorcery' | 'artifact' | 'enchantment' | 'planeswalker' | 'land' | 'other';

export const GROUP_ORDER: TypeGroup[] = [
  'creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land', 'other',
];

export const GROUP_LABEL: Record<TypeGroup, string> = {
  creature: 'Kreaturen',
  instant: 'Spontanzauber',
  sorcery: 'Hexereien',
  artifact: 'Artefakte',
  enchantment: 'Verzauberungen',
  planeswalker: 'Planeswalker',
  land: 'Länder',
  other: 'Sonstiges',
};

/** Prioritäten: Land > Kreatur > Planeswalker > Spontanzauber > Hexerei > Artefakt > Verzauberung. */
export function typeGroup(typeLine: string): TypeGroup {
  const t = typeLine.toLowerCase();
  if (t.includes('land')) return 'land';
  if (t.includes('creature')) return 'creature';
  if (t.includes('planeswalker')) return 'planeswalker';
  if (t.includes('instant')) return 'instant';
  if (t.includes('sorcery')) return 'sorcery';
  if (t.includes('artifact')) return 'artifact';
  if (t.includes('enchantment')) return 'enchantment';
  return 'other';
}

export interface EntryGroup {
  group: TypeGroup;
  label: string;
  count: number;
  entries: DeckEntry[];
}

export function groupEntries(entries: DeckEntry[]): EntryGroup[] {
  const buckets = new Map<TypeGroup, DeckEntry[]>();
  for (const e of entries) {
    const g = typeGroup(frontTypeLine(e.card));
    const list = buckets.get(g) ?? [];
    list.push(e);
    buckets.set(g, list);
  }
  return GROUP_ORDER.flatMap((group) => {
    const list = buckets.get(group);
    if (!list) return [];
    const sorted = [...list].sort((a, b) => a.card.cmc - b.card.cmc || a.card.name.localeCompare(b.card.name));
    return [{ group, label: GROUP_LABEL[group], count: sorted.reduce((n, e) => n + e.qty, 0), entries: sorted }];
  });
}

export function countCards(entries: DeckEntry[]): number {
  return entries.reduce((n, e) => n + e.qty, 0);
}

export const CURVE_MAX = 7;

/** Manakurve ohne Länder; Index 7 = "7+". */
export function manaCurve(entries: DeckEntry[]): number[] {
  const curve = new Array<number>(CURVE_MAX + 1).fill(0);
  for (const e of entries) {
    if (typeGroup(frontTypeLine(e.card)) === 'land') continue;
    const i = Math.min(Math.floor(e.card.cmc), CURVE_MAX);
    curve[i] = (curve[i] ?? 0) + e.qty;
  }
  return curve;
}

export type ColorCounts = Record<ColorSymbol, number>;

/** Zählt Manasymbole (Pips) je Farbe; Hybrid zählt für beide Farben. */
export function colorPips(entries: DeckEntry[]): ColorCounts {
  const out: ColorCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const e of entries) {
    for (const m of manaCost(e.card).matchAll(/\{([^}]+)\}/g)) {
      const symbol = m[1] ?? '';
      for (const part of symbol.split('/')) {
        if (part in out) out[part as ColorSymbol] += e.qty;
      }
    }
  }
  return out;
}
