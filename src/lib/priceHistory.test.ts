import { describe, expect, it } from 'vitest';
import type { Card } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { HISTORY_MAX, appendSnapshot, diffSnapshots, makeSnapshot } from './priceHistory';

const e = (name: string, eur: string | null, qty = 1): DeckEntry => ({
  card: { id: name, name, set: 's', set_name: 's', collector_number: '1', rarity: 'common', layout: 'normal', cmc: 1, prices: { eur, eur_foil: null } } as Card,
  qty, finish: 'nonfoil', tags: [], fetchedAt: 0,
});
const deck = (main: DeckEntry[]) => ({ commander: [], main, side: [] });

describe('priceHistory', () => {
  it('erstellt Snapshots mit Summe und Karten ohne Preis', () => {
    const s = makeSnapshot(deck([e('A', '2.50', 2), e('B', null), e('A', '2.50')]), 10);
    expect(s.total).toBe(7.5);
    expect(s.missing).toBe(1);
    expect(s.cards['A']).toEqual({ p: 2.5, q: 3 });
  });
  it('findet die größten Änderungen nach Auswirkung', () => {
    const prev = makeSnapshot(deck([e('A', '10.00'), e('B', '1.00', 4), e('C', '1.00')]), 1);
    const cur = makeSnapshot(deck([e('A', '9.00'), e('B', '1.50', 4), e('C', '1.00'), e('D', '5.00')]), 2);
    const d = diffSnapshots(prev, cur);
    expect(d.map((c) => [c.name, c.delta, c.impact])).toEqual([['B', 0.5, 2], ['A', -1, -1]]);
  });
  it('ignoriert neue Karten und Karten ohne Preis', () => {
    const prev = makeSnapshot(deck([e('A', null)]), 1);
    const cur = makeSnapshot(deck([e('A', '3.00')]), 2);
    expect(diffSnapshots(prev, cur)).toEqual([]);
  });
  it('begrenzt die Historie und ersetzt doppelte Stände derselben Minute', () => {
    let list = [] as ReturnType<typeof makeSnapshot>[];
    for (let i = 0; i < HISTORY_MAX + 5; i++) list = appendSnapshot(list, makeSnapshot(deck([e('A', String(i + 1))]), i * 120_000));
    expect(list).toHaveLength(HISTORY_MAX);
    const before = list.length;
    list = appendSnapshot(list, { ...(list[list.length - 1] as ReturnType<typeof makeSnapshot>), t: (list[list.length - 1]?.t ?? 0) + 5000 });
    expect(list).toHaveLength(before);
  });
});
