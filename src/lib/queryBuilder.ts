import type { SortOrder } from '../types/scryfall';

export type FilterColor = 'W' | 'U' | 'B' | 'R' | 'G' | 'C';
export type ColorMode = 'exact' | 'contains' | 'atMost';
export type CmcOp = '=' | '<=' | '>=' | '<' | '>';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';

export interface Filters {
  /** Freitext/Name (Scryfall-Syntax erlaubt) */
  text: string;
  colors: FilterColor[];
  colorMode: ColorMode;
  type: string;
  cmcOp: CmcOp;
  /** leer = kein CMC-Filter */
  cmc: string;
  rarities: Rarity[];
  format: string;
  set: string;
  oracle: string;
  /** Maximalpreis in EUR, leer = kein Filter */
  maxEur: string;
  order: SortOrder;
}

export const emptyFilters: Filters = {
  text: '',
  colors: [],
  colorMode: 'contains',
  type: '',
  cmcOp: '=',
  cmc: '',
  rarities: [],
  format: '',
  set: '',
  oracle: '',
  maxEur: '',
  order: 'name',
};

export const COLOR_ORDER: FilterColor[] = ['W', 'U', 'B', 'R', 'G', 'C'];
export const FORMATS = [
  'standard', 'pioneer', 'modern', 'legacy', 'vintage', 'commander', 'pauper',
  'brawl', 'historic', 'oathbreaker', 'premodern', 'penny',
] as const;
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'mythic'];

const COLOR_OP: Record<ColorMode, string> = { exact: '=', contains: '>=', atMost: '<=' };

/** Setzt Werte mit Sonderzeichen/Leerzeichen in Anführungszeichen. */
function quote(value: string): string {
  const v = value.trim().replace(/"/g, '');
  return /^[\w\-'*/]+$/.test(v) ? v : `"${v}"`;
}

export function colorClause(colors: FilterColor[], mode: ColorMode): string {
  if (colors.length === 0) return '';
  const colored = COLOR_ORDER.filter((c) => c !== 'C' && colors.includes(c));
  // Farblos kann nicht mit Farben kombiniert werden: Farben haben Vorrang.
  const letters = colored.length > 0 ? colored.join('') : 'C';
  return `c${COLOR_OP[mode]}${letters.toLowerCase()}`;
}

function parseNumber(value: string): number | null {
  const n = Number(value.trim().replace(',', '.'));
  return value.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
}

/** Baut den Scryfall-Query-String (ohne `order`, der ist ein eigener Parameter). */
export function buildQuery(f: Filters): string {
  const parts: string[] = [];
  const text = f.text.trim();
  if (text) parts.push(text);

  const color = colorClause(f.colors, f.colorMode);
  if (color) parts.push(color);

  for (const token of f.type.split(/\s+/).filter(Boolean)) parts.push(`t:${quote(token)}`);

  const cmc = parseNumber(f.cmc);
  if (cmc !== null) parts.push(`cmc${f.cmcOp}${cmc}`);

  if (f.rarities.length === 1) parts.push(`r:${f.rarities[0]}`);
  else if (f.rarities.length > 1) parts.push(`(${f.rarities.map((r) => `r:${r}`).join(' OR ')})`);

  if (f.format) parts.push(`f:${f.format}`);
  if (f.set) parts.push(`s:${f.set.toLowerCase()}`);

  const oracle = f.oracle.trim();
  if (oracle) parts.push(`o:${quote(oracle)}`);

  const eur = parseNumber(f.maxEur);
  if (eur !== null) parts.push(`eur<=${eur}`);

  return parts.join(' ');
}

export interface BuiltSearch {
  q: string;
  order: SortOrder;
}

export function buildSearch(f: Filters): BuiltSearch {
  return { q: buildQuery(f), order: f.order };
}
