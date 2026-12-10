import type { DeckEntry } from '../types/deck';
import { frontTypeLine } from './cardUtils';
import { CURVE_MAX, GROUP_LABEL, GROUP_ORDER, typeGroup } from './deckStats';
import type { ColorSymbol } from '../types/scryfall';

const isLand = (e: DeckEntry) => typeGroup(frontTypeLine(e.card)) === 'land';

export interface CurveSplit {
  creatures: number[];
  others: number[];
}

/** Manakurve ohne Länder, getrennt nach Kreaturen und Nicht-Kreaturen; Index 7 = „7+“. */
export function curveSplit(entries: DeckEntry[]): CurveSplit {
  const out: CurveSplit = { creatures: new Array<number>(CURVE_MAX + 1).fill(0), others: new Array<number>(CURVE_MAX + 1).fill(0) };
  for (const e of entries) {
    const g = typeGroup(frontTypeLine(e.card));
    if (g === 'land') continue;
    const target = g === 'creature' ? out.creatures : out.others;
    const i = Math.min(Math.floor(e.card.cmc), CURVE_MAX);
    target[i] = (target[i] ?? 0) + e.qty;
  }
  return out;
}

/** Durchschnittliche Manakosten der Nicht-Länder (null ohne Nicht-Länder). */
export function averageCmc(entries: DeckEntry[]): number | null {
  let sum = 0;
  let n = 0;
  for (const e of entries) {
    if (isLand(e)) continue;
    sum += e.card.cmc * e.qty;
    n += e.qty;
  }
  return n === 0 ? null : sum / n;
}

export const COLORS: ColorSymbol[] = ['W', 'U', 'B', 'R', 'G'];

export interface ColorSources {
  lands: number;
  /** Nicht-Länder, die diese Farbe erzeugen (Manasteine, Mana-Wesen, Rituale …) */
  others: number;
}

/** Quellen je Farbe über `produced_mana`; Karten ohne Angabe zählen nicht (Hinweis `unknown`). */
export function colorSources(entries: DeckEntry[]): { sources: Record<ColorSymbol, ColorSources>; unknown: number } {
  const sources = Object.fromEntries(COLORS.map((c) => [c, { lands: 0, others: 0 }])) as Record<ColorSymbol, ColorSources>;
  let unknown = 0;
  for (const e of entries) {
    const pm = e.card.produced_mana;
    if (pm === undefined) {
      // Länder ohne Datenfeld sind meist veraltete Kartendaten, Nicht-Länder erzeugen schlicht kein Mana.
      if (isLand(e) && e.card.legalities === undefined) unknown += e.qty;
      continue;
    }
    const land = isLand(e);
    for (const c of COLORS) {
      if (pm.includes(c)) sources[c][land ? 'lands' : 'others'] += e.qty;
    }
  }
  return { sources, unknown };
}

export interface CountRow {
  key: string;
  label: string;
  count: number;
}

export function typeDistribution(entries: DeckEntry[]): CountRow[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    const g = typeGroup(frontTypeLine(e.card));
    counts.set(g, (counts.get(g) ?? 0) + e.qty);
  }
  return GROUP_ORDER.filter((g) => counts.has(g)).map((g) => ({ key: g, label: GROUP_LABEL[g], count: counts.get(g) as number }));
}

const RARITY_ORDER = ['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus'];
const RARITY_LABEL: Record<string, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', mythic: 'Mythic', special: 'Special', bonus: 'Bonus' };

export function rarityDistribution(entries: DeckEntry[]): CountRow[] {
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.card.rarity, (counts.get(e.card.rarity) ?? 0) + e.qty);
  return [...counts.entries()]
    .sort(([a], [b]) => (RARITY_ORDER.indexOf(a) + 1 || 99) - (RARITY_ORDER.indexOf(b) + 1 || 99))
    .map(([key, count]) => ({ key, label: RARITY_LABEL[key] ?? key, count }));
}

export function landCount(entries: DeckEntry[]): number {
  return entries.filter(isLand).reduce((n, e) => n + e.qty, 0);
}

export type LandVerdict = 'low' | 'ok' | 'high';

/** Vergleicht die Länderzahl mit der Faustregel (Spanne). */
export function landVerdict(count: number, range: { min: number; max: number }): LandVerdict {
  return count < range.min ? 'low' : count > range.max ? 'high' : 'ok';
}
