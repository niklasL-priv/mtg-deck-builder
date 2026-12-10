import { describe, expect, it } from 'vitest';
import type { Card } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { simulateCheapest, topCards, totalsByType } from './priceStats';

const card = (name: string, eur: string | null, type_line = 'Instant', extra: Partial<Card> = {}): Card => ({
  id: `${name}-${eur}`, name, set: 's', set_name: 's', collector_number: '1', rarity: 'common', layout: 'normal',
  cmc: 1, type_line, prices: { eur, eur_foil: null }, ...extra,
});
const e = (c: Card, qty = 1): DeckEntry => ({ card: c, qty, finish: 'nonfoil', tags: [], fetchedAt: 0 });

describe('topCards', () => {
  const entries = [e(card('A', '10.00'), 1), e(card('B', '2.00', 'Creature'), 5), e(card('C', null)), e(card('A', '10.00'), 1)];
  it('fasst nach Name zusammen, sortiert und berechnet Anteile', () => {
    const top = topCards(entries);
    expect(top.map((t) => [t.name, t.qty, t.total])).toEqual([['A', 2, 20], ['B', 5, 10]]);
    expect(top[0]?.share).toBeCloseTo(2 / 3);
    expect(top.reduce((s, t) => s + t.share, 0)).toBeCloseTo(1);
  });
  it('begrenzt auf n und ignoriert Karten ohne Preis', () => {
    expect(topCards(entries, 1)).toHaveLength(1);
    expect(topCards([e(card('X', null))])).toEqual([]);
  });
});

describe('totalsByType', () => {
  it('summiert je Kategorie in fester Reihenfolge', () => {
    const r = totalsByType([e(card('L', '1.00', 'Basic Land — Island'), 3), e(card('K', '2.00', 'Creature — Elf'), 2), e(card('Z', null, 'Creature — Elf'))]);
    expect(r.map((g) => [g.label, g.total, g.missing])).toEqual([['Kreaturen', 4, 1], ['Länder', 3, 0]]);
  });
});

describe('simulateCheapest', () => {
  it('nimmt je Karte den günstigeren Preis und berechnet die Ersparnis', () => {
    const entries = [e(card('A', '5.00'), 2), e(card('B', '1.00')), e(card('C', null))];
    const best = new Map<string, Card>([['A', card('A', '1.50')], ['B', card('B', '3.00')], ['C', card('C', '0.20')]]);
    const r = simulateCheapest(entries, (x) => best.get(x.card.name) ?? null);
    expect(r.current.total).toBe(11);
    expect(r.cheapest.total).toBe(1.5 * 2 + 1 + 0.2);
    expect(r.cheapest.missing).toBe(0);
    expect(r.saving).toBeCloseTo(11 - 4.2);
  });
  it('ohne Treffer bleibt der aktuelle Preis', () => {
    const r = simulateCheapest([e(card('A', '5.00'))], () => null);
    expect(r.cheapest.total).toBe(5);
    expect(r.saving).toBe(0);
  });
});
