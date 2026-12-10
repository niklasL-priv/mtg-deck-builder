import { describe, expect, it } from 'vitest';
import type { Card } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { exportCsv, exportMtga, exportMtgo } from './exporters';
import { parseDeckList } from './deckParser';

const card = (name: string, extra: Partial<Card> = {}): Card => ({
  id: name, name, set: 'm10', set_name: 'M10', collector_number: '146', rarity: 'common', layout: 'normal', cmc: 1,
  prices: { eur: '1.50', eur_foil: '3.00' }, ...extra,
});
const e = (c: Card, qty = 1, finish: DeckEntry['finish'] = 'nonfoil', tags: string[] = []): DeckEntry => ({ card: c, qty, finish, tags, fetchedAt: 0 });
const deck = {
  commander: [e(card("Atraxa, Praetors' Voice"))],
  main: [e(card('Lightning Bolt'), 4), e(card('Fire // Ice', { layout: 'split' }), 1), e(card('Delver of Secrets // Insectile Aberration', { layout: 'transform' }))],
  side: [e(card('Negate & Co'), 2, 'foil')],
  maybe: [e(card('Brainstorm'), 1, 'nonfoil', ['Draw', 'a,b'])],
};

describe('Exporter', () => {
  it('MTGA: Abschnitte, Vorderseitennamen, Roundtrip', () => {
    const text = exportMtga(deck);
    expect(text).toContain('Commander\n1 Atraxa, Praetors\' Voice (M10) 146');
    expect(text).toContain('Deck\n4 Lightning Bolt (M10) 146\n1 Fire (M10) 146\n1 Delver of Secrets (M10) 146');
    expect(text).toContain('Sideboard\n2 Negate & Co (M10) 146');
    expect(text).not.toContain('Brainstorm');
    expect(parseDeckList(text).lines.map((l) => [l.name, l.zone])).toEqual([
      ["Atraxa, Praetors' Voice", 'commander'], ['Lightning Bolt', 'main'], ['Fire', 'main'], ['Delver of Secrets', 'main'], ['Negate & Co', 'side'],
    ]);
  });
  it('MTGO .dek: gültiges XML, Escaping, Commander im Sideboard, Split-Karten mit beiden Namen', () => {
    const xml = exportMtgo(deck);
    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>')).toBe(true);
    expect(xml).toContain('<Cards CatID="0" Quantity="4" Sideboard="false" Name="Lightning Bolt" />');
    expect(xml).toContain('Name="Fire // Ice"');
    expect(xml).toContain('Name="Delver of Secrets"');
    expect(xml).toContain('Quantity="2" Sideboard="true" Name="Negate &amp; Co"');
    expect(xml).toContain('Sideboard="true" Name="Atraxa, Praetors&apos; Voice"');
    expect(xml).not.toContain('Brainstorm');
    expect(xml.trimEnd().endsWith('</Deck>')).toBe(true);
  });
  it('CSV: Preise je Finish, Zeilensumme, Quoting', () => {
    const lines = exportCsv(deck).split('\n');
    expect(lines[0]).toBe('Zone,Count,Name,Edition,Collector Number,Finish,Unit Price EUR,Total EUR,Tags');
    expect(lines).toContain('Main,4,Lightning Bolt,M10,146,nonfoil,1.50,6.00,');
    expect(lines).toContain('Sideboard,2,Negate & Co,M10,146,foil,3.00,6.00,');
    expect(lines).toContain('Commander,1,"Atraxa, Praetors\' Voice",M10,146,nonfoil,1.50,1.50,');
    expect(lines).toContain('Maybeboard,1,Brainstorm,M10,146,nonfoil,1.50,1.50,"Draw; a,b"');
  });
  it('CSV: fehlender Preis bleibt leer', () => {
    const csv = exportCsv({ commander: [], side: [], maybe: [], main: [e(card('X', { prices: { eur: null, eur_foil: null } }))] });
    expect(csv.split('\n')[1]).toBe('Main,1,X,M10,146,nonfoil,,,');
  });
});
