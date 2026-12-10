import type { Card, Finish } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';

export type PriceSource = 'eur' | 'eur_foil';

export interface UnitPrice {
  value: number;
  source: PriceSource;
}

function toNumber(s: string | null | undefined): number | null {
  if (s === null || s === undefined || s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Einzelpreis: nonfoil `eur` (Fallback `eur_foil`); foil und etched `eur_foil` (Fallback `eur`).
 * Scryfall liefert keinen Etched-Preis in EUR, daher gilt für Etched der Foil-Preis.
 * `null` = kein Preis vorhanden.
 */
export function unitPrice(card: Card, finish: Finish): UnitPrice | null {
  const foil = finish !== 'nonfoil';
  const eur = toNumber(card.prices?.eur);
  const foilPrice = toNumber(card.prices?.eur_foil);
  const order: [PriceSource, number | null][] = foil
    ? [['eur_foil', foilPrice], ['eur', eur]]
    : [['eur', eur], ['eur_foil', foilPrice]];
  for (const [source, value] of order) if (value !== null) return { value, source };
  return null;
}

/** Zeilensumme in Cent-genauer Arithmetik; `null` ohne Preis. */
export function lineTotal(entry: DeckEntry): number | null {
  const p = unitPrice(entry.card, entry.finish);
  return p ? Math.round(p.value * 100 * entry.qty) / 100 : null;
}

export interface PriceSum {
  total: number;
  /** Anzahl Karten (Stückzahl), für die kein Preis vorliegt */
  missing: number;
  cards: number;
}

export function sumEntries(entries: DeckEntry[]): PriceSum {
  let cents = 0;
  let missing = 0;
  let cards = 0;
  for (const e of entries) {
    cards += e.qty;
    const p = unitPrice(e.card, e.finish);
    if (p) cents += Math.round(p.value * 100) * e.qty;
    else missing += e.qty;
  }
  return { total: cents / 100, missing, cards };
}

export function combineSums(...sums: PriceSum[]): PriceSum {
  const cents = sums.reduce((a, s) => a + Math.round(s.total * 100), 0);
  return {
    total: cents / 100,
    missing: sums.reduce((a, s) => a + s.missing, 0),
    cards: sums.reduce((a, s) => a + s.cards, 0),
  };
}

/** Günstigster Druck mit Preis; bei Gleichstand der erste in der Liste. */
export function cheapestPrint(prints: Card[], finish: Finish): Card | null {
  let best: Card | null = null;
  let bestPrice = Infinity;
  for (const c of prints) {
    const p = unitPrice(c, finish);
    if (p && p.value < bestPrice) {
      best = c;
      bestPrice = p.value;
    }
  }
  return best;
}

export function formatEur(value: number | null): string {
  if (value === null) return '–';
  return value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}
