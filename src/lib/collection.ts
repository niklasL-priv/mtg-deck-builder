import type { DeckEntry } from '../types/deck';
import type { Card } from '../types/scryfall';
import { frontName, frontTypeLine } from './cardUtils';
import { normalizeName, parseDeckList } from './deckParser';
import { unitPrice } from './price';

export interface CollectionItem {
  name: string;
  qty: number;
  set?: string;
  collectorNumber?: string;
}

export const itemKey = (i: Pick<CollectionItem, 'name' | 'set' | 'collectorNumber'>) =>
  `${normalizeName(i.name)}|${i.set ?? ''}|${i.collectorNumber ?? ''}`;

/** Schlüssel für den Abgleich mit Deckkarten: Vorderseitenname, ohne Akzente/Groß-Kleinschreibung. */
export const nameKey = (name: string) => normalizeName(frontName(name));

/* ----------------------------------------------------------------- Parsen */

function splitCsvLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] as string;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

const ALIASES = {
  qty: ['count', 'quantity', 'qty', 'anzahl', 'amount', 'menge', 'reg qty'],
  name: ['name', 'card name', 'card', 'kartenname', 'englischer name', 'english name'],
  set: ['set code', 'edition code', 'set', 'edition', 'expansion code'],
  cn: ['collector number', "collector's number", 'card number', 'number', 'nummer', 'cn'],
} as const;

const findCol = (header: string[], names: readonly string[]): number =>
  header.findIndex((h) => names.includes(h.toLowerCase().replace(/^﻿/, '')));

export interface ParsedCollection {
  items: CollectionItem[];
  /** Zeilen, die nicht verstanden wurden */
  skipped: string[];
}

/** Liest Textlisten („4 Lightning Bolt (M10) 146“) oder CSV (Header mit Name/Count/Set/Number-Spalten). */
export function parseCollection(text: string): ParsedCollection {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const first = lines[0] ?? '';
  const delim = [',', ';', '\t'].map((d) => ({ d, n: first.split(d).length })).sort((a, b) => b.n - a.n)[0];
  if (delim && delim.n > 1) {
    const header = splitCsvLine(first, delim.d);
    const nameCol = findCol(header, ALIASES.name);
    if (nameCol >= 0) {
      const qtyCol = findCol(header, ALIASES.qty);
      const setCol = findCol(header, ALIASES.set);
      const cnCol = findCol(header, ALIASES.cn);
      const items: CollectionItem[] = [];
      const skipped: string[] = [];
      for (const line of lines.slice(1)) {
        const cells = splitCsvLine(line, delim.d);
        const name = cells[nameCol]?.trim();
        const qty = qtyCol >= 0 ? parseInt(cells[qtyCol] ?? '1', 10) : 1;
        if (!name || !Number.isFinite(qty) || qty <= 0) { skipped.push(line); continue; }
        const set = setCol >= 0 ? cells[setCol]?.trim().toLowerCase() : undefined;
        const cn = cnCol >= 0 ? cells[cnCol]?.trim() : undefined;
        items.push({ name, qty, set: set && /^[a-z0-9]{2,6}$/.test(set) ? set : undefined, collectorNumber: cn || undefined });
      }
      return { items: mergeItems([], items), skipped };
    }
  }
  const parsed = parseDeckList(text);
  return {
    items: mergeItems([], parsed.lines.map((l) => ({ name: l.name, qty: l.qty, set: l.set, collectorNumber: l.collectorNumber }))),
    skipped: parsed.unparsed,
  };
}

export function mergeItems(existing: CollectionItem[], incoming: CollectionItem[]): CollectionItem[] {
  const map = new Map<string, CollectionItem>();
  for (const i of [...existing, ...incoming]) {
    const k = itemKey(i);
    const cur = map.get(k);
    if (cur) cur.qty += i.qty;
    else map.set(k, { ...i });
  }
  return [...map.values()];
}

/** Besitz je Kartenname (alle Drucke zusammengezählt). */
export function ownedMap(items: CollectionItem[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of items) m.set(nameKey(i.name), (m.get(nameKey(i.name)) ?? 0) + i.qty);
  return m;
}

/* ------------------------------------------------------- Abgleich mit Deck */

export interface MissingCard {
  name: string;
  need: number;
  have: number;
  missing: number;
  card: Card;
  unit: number | null;
  /** Kosten der fehlenden Exemplare (null ohne Preis) */
  cost: number | null;
}

const isBasicLand = (c: Card) => /\bBasic\b.*\bLand\b/.test(frontTypeLine(c));

/** Bedarf je Karte (über alle übergebenen Einträge) gegen die Sammlung. Standardländer zählen nicht. */
export function deckOwnership(entries: DeckEntry[], owned: Map<string, number>): MissingCard[] {
  const byName = new Map<string, MissingCard>();
  for (const e of entries) {
    if (isBasicLand(e.card)) continue;
    const k = nameKey(e.card.name);
    const cur = byName.get(k);
    if (cur) {
      cur.need += e.qty;
    } else {
      const unit = unitPrice(e.card, e.finish)?.value ?? null;
      byName.set(k, { name: e.card.name, need: e.qty, have: owned.get(k) ?? 0, missing: 0, card: e.card, unit, cost: null });
    }
  }
  return [...byName.values()].map((m) => {
    const missing = Math.max(0, m.need - m.have);
    return { ...m, missing, cost: m.unit === null ? null : Math.round(m.unit * 100) * missing / 100 };
  });
}

export interface BuySummary {
  list: MissingCard[];
  /** Summe der Kosten für fehlende Karten mit Preis */
  cost: number;
  missingCount: number;
  withoutPrice: number;
}

export function buySummary(entries: DeckEntry[], owned: Map<string, number>): BuySummary {
  const list = deckOwnership(entries, owned).filter((m) => m.missing > 0).sort((a, b) => a.name.localeCompare(b.name));
  return {
    list,
    cost: list.reduce((s, m) => s + Math.round((m.cost ?? 0) * 100), 0) / 100,
    missingCount: list.reduce((s, m) => s + m.missing, 0),
    withoutPrice: list.filter((m) => m.cost === null).reduce((s, m) => s + m.missing, 0),
  };
}

/** Wants-Liste als Text („2 Lightning Bolt“), geeignet zum Einfügen in Cardmarket. */
export function wantsText(list: MissingCard[]): string {
  return list.map((m) => `${m.missing} ${m.name}`).join('\n');
}

/** Validiert gespeicherte/importierte Sammlungsdaten. */
export function sanitizeItems(raw: unknown): CollectionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((i: unknown) => {
    if (typeof i !== 'object' || i === null) return [];
    const r = i as Record<string, unknown>;
    if (typeof r.name !== 'string' || typeof r.qty !== 'number' || r.qty <= 0) return [];
    return [{
      name: r.name, qty: Math.floor(r.qty),
      set: typeof r.set === 'string' ? r.set : undefined,
      collectorNumber: typeof r.collectorNumber === 'string' ? r.collectorNumber : undefined,
    }];
  });
}
