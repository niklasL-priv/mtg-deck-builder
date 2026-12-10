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

/** Kontext des aktiven Decks für automatische Zusatzfilter. */
export interface DeckContext {
  /** Scryfall-Formatschlüssel des Deck-Formats (z. B. "modern"); undefined bei Freiform */
  legalityKey?: string;
  /** Farbidentität des Commanders; undefined/null = kein Commander gewählt */
  commanderIdentity?: string[] | null;
}

export interface SearchOptions {
  restrictFormat: boolean;
  restrictIdentity: boolean;
  lang: 'en' | 'de';
}

export const defaultSearchOptions: SearchOptions = { restrictFormat: true, restrictIdentity: true, lang: 'en' };

/** Automatische Zusatzbedingungen (Format-Legalität, Commander-Farbidentität, Sprache). */
export function extraClauses(ctx: DeckContext | undefined, opts: SearchOptions): string[] {
  const out: string[] = [];
  if (opts.restrictFormat && ctx?.legalityKey) out.push(`f:${ctx.legalityKey}`);
  if (opts.restrictIdentity && ctx?.commanderIdentity) {
    const letters = COLOR_ORDER.filter((c) => c !== 'C' && ctx.commanderIdentity?.includes(c)).join('').toLowerCase();
    out.push(`id<=${letters || 'c'}`);
  }
  if (opts.lang === 'de') out.push('lang:de');
  return out;
}

export interface BuiltSearch {
  q: string;
  order: SortOrder;
  /** Nur die Zusatzbedingungen (zur Anzeige) */
  extras: string;
  /** Query ohne Zusatzbedingungen; leer = nichts gesucht */
  base: string;
}

export function buildSearch(f: Filters, ctx?: DeckContext, opts: SearchOptions = { ...defaultSearchOptions, restrictFormat: false, restrictIdentity: false }): BuiltSearch {
  const base = buildQuery(f);
  const extras = extraClauses(ctx, opts).join(' ');
  return { q: [base, extras].filter(Boolean).join(' '), order: f.order, extras, base };
}
