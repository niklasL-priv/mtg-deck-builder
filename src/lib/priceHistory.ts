import type { DeckEntry } from '../types/deck';
import { playedEntries } from './deckOps';
import { unitPrice } from './price';

export const HISTORY_MAX = 30;

export interface Snapshot {
  t: number;
  total: number;
  missing: number;
  /** je Kartenname: Einzelpreis (null = kein Preis) und Stückzahl */
  cards: Record<string, { p: number | null; q: number }>;
}

export function makeSnapshot(deck: { commander: DeckEntry[]; main: DeckEntry[]; side: DeckEntry[] }, t: number): Snapshot {
  const cards: Snapshot['cards'] = {};
  let cents = 0;
  let missing = 0;
  for (const e of playedEntries(deck)) {
    const p = unitPrice(e.card, e.finish)?.value ?? null;
    if (p === null) missing += e.qty;
    else cents += Math.round(p * 100) * e.qty;
    const cur = cards[e.card.name];
    cards[e.card.name] = { p, q: (cur?.q ?? 0) + e.qty };
  }
  return { t, total: cents / 100, missing, cards };
}

export interface PriceChange {
  name: string;
  from: number;
  to: number;
  /** Änderung des Einzelpreises */
  delta: number;
  /** Auswirkung auf die Decksumme (delta × Anzahl) */
  impact: number;
}

/** Karten mit der größten Preisänderung zwischen zwei Ständen (nur Karten, die in beiden einen Preis haben). */
export function diffSnapshots(prev: Snapshot, cur: Snapshot, n = 5): PriceChange[] {
  const out: PriceChange[] = [];
  for (const [name, c] of Object.entries(cur.cards)) {
    const p = prev.cards[name];
    if (!p || p.p === null || c.p === null) continue;
    const delta = Math.round((c.p - p.p) * 100) / 100;
    if (delta === 0) continue;
    out.push({ name, from: p.p, to: c.p, delta, impact: Math.round(delta * c.q * 100) / 100 });
  }
  return out.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact) || a.name.localeCompare(b.name)).slice(0, n);
}

/** Hängt einen Stand an (max. HISTORY_MAX; ein Stand in derselben Minute mit gleicher Summe wird ersetzt). */
export function appendSnapshot(list: Snapshot[], snap: Snapshot): Snapshot[] {
  const last = list[list.length - 1];
  const base = last && snap.t - last.t < 60_000 && last.total === snap.total ? list.slice(0, -1) : list;
  return [...base, snap].slice(-HISTORY_MAX);
}
