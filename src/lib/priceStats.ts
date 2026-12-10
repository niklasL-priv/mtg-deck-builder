import type { Card } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { frontTypeLine } from './cardUtils';
import { GROUP_LABEL, GROUP_ORDER, typeGroup } from './deckStats';
import { lineTotal, sumEntries, unitPrice, type PriceSum } from './price';

export interface TopCard {
  name: string;
  qty: number;
  total: number;
  /** Anteil am Gesamtpreis (0..1) */
  share: number;
  card: Card;
}

const cents = (v: number) => Math.round(v * 100);

/** Teuerste Karten (nach Name zusammengefasst) mit Anteil am Gesamtpreis der übergebenen Einträge. */
export function topCards(entries: DeckEntry[], n = 10): TopCard[] {
  const byName = new Map<string, TopCard>();
  let grand = 0;
  for (const e of entries) {
    const t = lineTotal(e);
    if (t === null) continue;
    grand += cents(t);
    const cur = byName.get(e.card.name);
    if (cur) {
      cur.qty += e.qty;
      cur.total = (cents(cur.total) + cents(t)) / 100;
    } else byName.set(e.card.name, { name: e.card.name, qty: e.qty, total: t, share: 0, card: e.card });
  }
  return [...byName.values()]
    .map((c) => ({ ...c, share: grand > 0 ? cents(c.total) / grand : 0 }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, n);
}

export interface GroupTotal extends PriceSum {
  label: string;
}

/** Preis je Typ-Kategorie (Kreaturen, Länder, …), nur Kategorien mit Karten. */
export function totalsByType(entries: DeckEntry[]): GroupTotal[] {
  return GROUP_ORDER.flatMap((g) => {
    const list = entries.filter((e) => typeGroup(frontTypeLine(e.card)) === g);
    return list.length > 0 ? [{ label: GROUP_LABEL[g], ...sumEntries(list) }] : [];
  });
}

export interface CheapestSimulation {
  current: PriceSum;
  cheapest: PriceSum;
  /** Ersparnis in EUR (>= 0) */
  saving: number;
}

/** Gesamtsumme, wenn jede Karte im günstigsten bekannten Druck gekauft würde (`lookup` liefert ihn). */
export function simulateCheapest(entries: DeckEntry[], lookup: (e: DeckEntry) => Card | null): CheapestSimulation {
  let c = 0;
  let missing = 0;
  let cards = 0;
  for (const e of entries) {
    cards += e.qty;
    const cur = unitPrice(e.card, e.finish)?.value;
    const alt = (() => {
      const best = lookup(e);
      return best ? unitPrice(best, e.finish)?.value : undefined;
    })();
    const candidates = [cur, alt].filter((v): v is number => v !== undefined);
    if (candidates.length === 0) missing += e.qty;
    else c += cents(Math.min(...candidates)) * e.qty;
  }
  const current = sumEntries(entries);
  const cheapest: PriceSum = { total: c / 100, missing, cards };
  return { current, cheapest, saving: Math.max(0, (cents(current.total) - c) / 100) };
}
