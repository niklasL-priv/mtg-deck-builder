import type { DeckEntry } from '../types/deck';
import type { ColorSymbol } from '../types/scryfall';
import { frontTypeLine, manaCost } from './cardUtils';

export const CURVE_MAX = 7;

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
  group: string;
  label: string;
  count: number;
  entries: DeckEntry[];
}

export type GroupMode = 'type' | 'cmc' | 'color' | 'tag';

const COLOR_LABEL: Record<string, string> = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' };
const COLOR_KEYS = ['W', 'U', 'B', 'R', 'G'];

interface Bucket { key: string; label: string; order: number }

function bucketFor(e: DeckEntry, mode: GroupMode): Bucket {
  const tg = typeGroup(frontTypeLine(e.card));
  switch (mode) {
    case 'type':
      return { key: tg, label: GROUP_LABEL[tg], order: GROUP_ORDER.indexOf(tg) };
    case 'cmc': {
      if (tg === 'land') return { key: 'land', label: GROUP_LABEL.land, order: 99 };
      const n = Math.min(Math.floor(e.card.cmc), CURVE_MAX);
      return { key: `cmc${n}`, label: n === CURVE_MAX ? `Manawert ${n}+` : `Manawert ${n}`, order: n };
    }
    case 'color': {
      if (tg === 'land') return { key: 'land', label: GROUP_LABEL.land, order: 99 };
      const colors = e.card.colors ?? e.card.color_identity ?? [];
      if (colors.length === 0) return { key: 'colorless', label: 'Farblos', order: 7 };
      if (colors.length > 1) return { key: 'multi', label: 'Mehrfarbig', order: 6 };
      const c = colors[0] ?? 'W';
      return { key: c, label: COLOR_LABEL[c] ?? c, order: COLOR_KEYS.indexOf(c) };
    }
    case 'tag': {
      const t = e.tags[0];
      return t ? { key: `tag:${t.toLowerCase()}`, label: t, order: 0 } : { key: 'notag', label: 'Ohne Tag', order: 1 };
    }
  }
}

/** Gruppiert Einträge; innerhalb der Gruppe nach CMC, dann Name sortiert. Tag-Gruppierung nutzt das erste Tag. */
export function groupEntries(entries: DeckEntry[], mode: GroupMode = 'type'): EntryGroup[] {
  const buckets = new Map<string, { b: Bucket; list: DeckEntry[] }>();
  for (const e of entries) {
    const b = bucketFor(e, mode);
    const cur = buckets.get(b.key) ?? { b, list: [] };
    cur.list.push(e);
    buckets.set(b.key, cur);
  }
  return [...buckets.values()]
    .sort((x, y) => x.b.order - y.b.order || x.b.label.localeCompare(y.b.label))
    .map(({ b, list }) => {
      const sorted = [...list].sort((a, c) => a.card.cmc - c.card.cmc || a.card.name.localeCompare(c.card.name));
      return { group: b.key, label: b.label, count: sorted.reduce((n, e) => n + e.qty, 0), entries: sorted };
    });
}

export function countCards(entries: DeckEntry[]): number {
  return entries.reduce((n, e) => n + e.qty, 0);
}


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
