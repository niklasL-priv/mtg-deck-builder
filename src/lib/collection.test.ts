import { describe, expect, it } from 'vitest';
import type { Card } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { buySummary, deckOwnership, mergeItems, ownedMap, parseCollection, wantsText } from './collection';

const card = (name: string, eur: string | null, type_line = 'Instant'): Card => ({
  id: name, name, set: 's', set_name: 's', collector_number: '1', rarity: 'common', layout: 'normal',
  cmc: 1, type_line, prices: { eur, eur_foil: null },
});
const e = (c: Card, qty = 1): DeckEntry => ({ card: c, qty, finish: 'nonfoil', tags: [], fetchedAt: 0 });

describe('parseCollection', () => {
  it('Textliste mit Druck', () => {
    const r = parseCollection('4 Lightning Bolt\n2 Counterspell (MH2) 267\n1 Lightning Bolt');
    expect(r.items).toEqual([
      { name: 'Lightning Bolt', qty: 5, set: undefined, collectorNumber: undefined },
      { name: 'Counterspell', qty: 2, set: 'mh2', collectorNumber: '267' },
    ]);
  });
  it('CSV (Moxfield-/Deckbox-ähnlich) mit Anführungszeichen', () => {
    const csv = 'Count,Name,Edition,Collector Number\n3,"Fire // Ice",mh2,290\n1,"Urza, Lord Protector",,\n0,Skip,,\n';
    const r = parseCollection(csv);
    expect(r.items.map((i) => [i.name, i.qty, i.set, i.collectorNumber])).toEqual([
      ['Fire // Ice', 3, 'mh2', '290'],
      ['Urza, Lord Protector', 1, undefined, undefined],
    ]);
    expect(r.skipped).toEqual(['0,Skip,,']);
  });
  it('CSV mit Semikolon und deutschen Spaltennamen', () => {
    const r = parseCollection('Anzahl;Name;Edition\n2;Sol Ring;C21');
    expect(r.items).toEqual([{ name: 'Sol Ring', qty: 2, set: 'c21', collectorNumber: undefined }]);
  });
  it('CSV ohne Mengen-Spalte zählt 1', () => {
    expect(parseCollection('Name,Set\nSol Ring,c21').items[0]?.qty).toBe(1);
  });
  it('mergeItems addiert gleiche Drucke', () => {
    expect(mergeItems([{ name: 'A', qty: 1 }], [{ name: 'a', qty: 2 }])).toHaveLength(1);
  });
});

describe('Deckabgleich', () => {
  const owned = ownedMap([{ name: 'Lightning Bolt', qty: 2 }, { name: 'Fire', qty: 1, set: 'mh2' }, { name: 'Lightning Bolt', qty: 1, set: 'm10' }]);
  it('zählt Besitz über alle Drucke, Vorderseitenname für Doppelkarten', () => {
    expect(owned.get('lightning bolt')).toBe(3);
    const r = deckOwnership([e(card('Fire // Ice', '1.00'))], owned);
    expect(r[0]).toMatchObject({ need: 1, have: 1, missing: 0 });
  });
  it('berechnet fehlende Karten und Kosten, ignoriert Standardländer', () => {
    const s = buySummary(
      [e(card('Lightning Bolt', '2.00'), 4), e(card('Sol Ring', '1.50')), e(card('Mystery', null)), e(card('Island', '0.10', 'Basic Land — Island'), 20)],
      owned,
    );
    expect(s.list.map((m) => [m.name, m.missing])).toEqual([['Lightning Bolt', 1], ['Mystery', 1], ['Sol Ring', 1]]);
    expect(s.cost).toBe(3.5);
    expect(s.missingCount).toBe(3);
    expect(s.withoutPrice).toBe(1);
  });
  it('fasst Kopien über Zonen zusammen und exportiert die Wants-Liste', () => {
    const s = buySummary([e(card('Sol Ring', '1.00'), 1), e(card('Sol Ring', '1.00'), 1)], new Map());
    expect(wantsText(s.list)).toBe('2 Sol Ring');
  });
});
