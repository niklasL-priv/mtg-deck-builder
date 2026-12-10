import { describe, expect, it } from 'vitest';
import type { Card, Finish } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { cheapestPrint, combineSums, formatEur, lineTotal, sumEntries, unitPrice } from './price';

const card = (id: string, eur: string | null, eur_foil: string | null = null): Card => ({
  id, name: 'X', set: 'abc', set_name: 'Abc', collector_number: '1', rarity: 'common',
  layout: 'normal', cmc: 1, prices: { eur, eur_foil },
});
const entry = (c: Card, qty = 1, finish: Finish = 'nonfoil'): DeckEntry => ({ card: c, qty, finish, tags: [], fetchedAt: 0 });

describe('unitPrice', () => {
  it('nimmt eur, Fallback eur_foil', () => {
    expect(unitPrice(card('a', '1.50', '3.00'), 'nonfoil')).toEqual({ value: 1.5, source: 'eur' });
    expect(unitPrice(card('a', null, '3.00'), 'nonfoil')).toEqual({ value: 3, source: 'eur_foil' });
  });
  it('Foil bevorzugt eur_foil, Fallback eur', () => {
    expect(unitPrice(card('a', '1.50', '3.00'), 'foil')).toEqual({ value: 3, source: 'eur_foil' });
    expect(unitPrice(card('a', '1.50', null), 'foil')).toEqual({ value: 1.5, source: 'eur' });
  });
  it('null ohne Preis', () => {
    expect(unitPrice(card('a', null, null), 'nonfoil')).toBeNull();
  });
});

describe('Summen', () => {
  it('Zeilensumme ist cent-genau', () => {
    expect(lineTotal(entry(card('a', '0.10'), 3))).toBe(0.3);
    expect(lineTotal(entry(card('a', null), 3))).toBeNull();
  });
  it('zählt Karten ohne Preis nach Stückzahl', () => {
    const s = sumEntries([entry(card('a', '2.00'), 4), entry(card('b', null), 3), entry(card('c', '0.25'), 2, 'nonfoil')]);
    expect(s).toEqual({ total: 8.5, missing: 3, cards: 9 });
  });
  it('kombiniert Summen', () => {
    const a = sumEntries([entry(card('a', '1.10'))]);
    const b = sumEntries([entry(card('b', '2.20')), entry(card('c', null))]);
    expect(combineSums(a, b)).toEqual({ total: 3.3, missing: 1, cards: 3 });
  });
  it('Foil-Toggle ändert Summe', () => {
    expect(sumEntries([entry(card('a', '1.00', '5.00'), 2, 'foil')]).total).toBe(10);
  });
});

describe('cheapestPrint', () => {
  it('wählt den billigsten Druck mit Preis', () => {
    const prints = [card('a', null), card('b', '3.00'), card('c', '0.50'), card('d', '0.50')];
    expect(cheapestPrint(prints, 'nonfoil')?.id).toBe('c');
  });
  it('null, wenn kein Druck einen Preis hat', () => {
    expect(cheapestPrint([card('a', null)], 'nonfoil')).toBeNull();
  });
  it('berücksichtigt Foil', () => {
    const prints = [card('a', '1.00', '9.00'), card('b', '5.00', '2.00')];
    expect(cheapestPrint(prints, 'foil')?.id).toBe('b');
    expect(cheapestPrint(prints, 'nonfoil')?.id).toBe('a');
  });
});

describe('formatEur', () => {
  it('formatiert', () => {
    expect(formatEur(null)).toBe('–');
    expect(formatEur(1.5)).toContain('1,50');
  });
});
