import { describe, expect, it } from 'vitest';
import type { Card, Finish } from '../types/scryfall';
import { formatDeckList, identifierFor, matchCard, normalizeName, parseDeckList } from './deckParser';

const card = (name: string, set = 'm10', cn = '146'): Card => ({
  id: name + set + cn, name, set, set_name: set, collector_number: cn, rarity: 'common',
  layout: 'normal', cmc: 1, prices: { eur: null, eur_foil: null },
});

describe('parseDeckList', () => {
  it('liest Menge und Name, auch mit x', () => {
    const r = parseDeckList('4 Lightning Bolt\n2x Counterspell');
    expect(r.lines.map((l) => [l.qty, l.name, l.zone])).toEqual([
      [4, 'Lightning Bolt', 'main'],
      [2, 'Counterspell', 'main'],
    ]);
  });
  it('liest Set und Sammlernummer', () => {
    const [l] = parseDeckList('1 Lightning Bolt (M10) 146').lines;
    expect(l).toMatchObject({ name: 'Lightning Bolt', set: 'm10', collectorNumber: '146' });
  });
  it('erkennt Foil-Markierung', () => {
    const [l] = parseDeckList('1 Lightning Bolt (M10) 146 *F*').lines;
    expect(l).toMatchObject({ name: 'Lightning Bolt', finish: 'foil' });
  });
  it('erkennt Etched und Maybeboard', () => {
    const r = parseDeckList('Deck\n1 A *E*\n\nMaybeboard\n1 B');
    expect(r.lines.map((l) => [l.name, l.finish, l.zone])).toEqual([['A', 'etched', 'main'], ['B', 'nonfoil', 'maybe']]);
  });
  it('Leerzeile trennt Sideboard', () => {
    const r = parseDeckList('4 A\n3 B\n\n2 C\n1 D');
    expect(r.lines.map((l) => l.zone)).toEqual(['main', 'main', 'side', 'side']);
  });
  it('führende Leerzeilen erzeugen kein Sideboard', () => {
    expect(parseDeckList('\n\n4 A').lines[0]?.zone).toBe('main');
  });
  it('Überschriften (Sideboard/Commander/Deck) haben Vorrang vor Leerzeilen', () => {
    const r = parseDeckList('Commander\n1 Atraxa, Praetors\' Voice\n\nDeck\n1 Sol Ring\n\n1 Island\n\nSideboard\n1 Naturalize');
    expect(r.lines.map((l) => [l.name, l.zone])).toEqual([
      ["Atraxa, Praetors' Voice", 'commander'],
      ['Sol Ring', 'main'],
      ['Island', 'main'],
      ['Naturalize', 'side'],
    ]);
  });
  it('SB:-Präfix', () => {
    const r = parseDeckList('4 A\nSB: 2 B');
    expect(r.lines[1]).toMatchObject({ name: 'B', qty: 2, zone: 'side' });
  });
  it('doppelseitige Karten bleiben ganz', () => {
    expect(parseDeckList('1 Fire // Ice').lines[0]?.name).toBe('Fire // Ice');
  });
  it('fasst Duplikate zusammen', () => {
    const r = parseDeckList('2 Island\n3 Island');
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]?.qty).toBe(5);
  });
  it('ignoriert Kommentare, Zeile ohne Menge zählt als 1', () => {
    const r = parseDeckList('// kommentar\n# noch einer\nSol Ring');
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toMatchObject({ qty: 1, name: 'Sol Ring' });
  });
  it('meldet unlesbare Zeilen', () => {
    expect(parseDeckList('4 (broken)').unparsed).toEqual(['4 (broken)']);
  });
  it('CRLF', () => {
    expect(parseDeckList('1 A\r\n\r\n1 B').lines.map((l) => l.zone)).toEqual(['main', 'side']);
  });
});

describe('Auflösung', () => {
  it('Identifier: Set+Nummer oder Name', () => {
    const [a, b] = parseDeckList('1 Bolt (M10) 146\n1 Sol Ring').lines;
    expect(identifierFor(a!)).toEqual({ set: 'm10', collector_number: '146' });
    expect(identifierFor(b!)).toEqual({ name: 'Sol Ring' });
  });
  it('matchCard: exakter Druck, Name ohne Groß/Klein und Vorderseite', () => {
    const cards = [card('Lightning Bolt', 'm10', '146'), card('Fire // Ice', 'mh2', '290')];
    const [a, b, c] = parseDeckList('1 lightning bolt (M10) 146\n1 Fire\n1 Nope').lines;
    expect(matchCard(a!, cards)?.name).toBe('Lightning Bolt');
    expect(matchCard(b!, cards)?.name).toBe('Fire // Ice');
    expect(matchCard(c!, cards)).toBeUndefined();
  });
  it('normalizeName', () => {
    expect(normalizeName('Lim-Dûl’s Vault')).toBe('lim-dul’s vault');
    expect(normalizeName('Fire//Ice')).toBe('fire // ice');
  });
});

describe('formatDeckList', () => {
  const e = (name: string, qty: number, foil = false) => ({ card: card(name), qty, finish: (foil ? 'foil' : 'nonfoil') as Finish });
  it('Main, Leerzeile, Sideboard', () => {
    const text = formatDeckList({ main: [e('A', 4), e('B', 1, true)], side: [e('C', 2)], commander: [] });
    expect(text).toBe('4 A (M10) 146\n1 B (M10) 146 *F*\n\nSideboard\n2 C (M10) 146');
  });
  it('ohne Drucke', () => {
    expect(formatDeckList({ main: [e('A', 4)], side: [], commander: [] }, false)).toBe('4 A');
  });
  it('Commander-Abschnitt und Roundtrip', () => {
    const input = { main: [e('A', 4)], side: [e('C', 2)], commander: [e('K', 1)] };
    const parsed = parseDeckList(formatDeckList(input));
    expect(parsed.lines.map((l) => [l.name, l.qty, l.zone])).toEqual([
      ['K', 1, 'commander'], ['A', 4, 'main'], ['C', 2, 'side'],
    ]);
  });
});

describe('Fremdformate', () => {
  it('Moxfield: Set/Nummer, *F*, SIDEBOARD:', () => {
    const r = parseDeckList('1 Sol Ring (C21) 263 *F*\n4 Island (M20) 268\n\nSIDEBOARD:\n2 Negate (TMT) 47');
    expect(r.lines.map((l) => [l.name, l.set, l.collectorNumber, l.finish, l.zone])).toEqual([
      ['Sol Ring', 'c21', '263', 'foil', 'main'], ['Island', 'm20', '268', 'nonfoil', 'main'], ['Negate', 'tmt', '47', 'nonfoil', 'side'],
    ]);
  });
  it('MTGA: About-Block, Deck/Sideboard/Commander, ///', () => {
    const r = parseDeckList('About\nName Mein Deck\n\nCommander\n1 Atraxa, Praetors\' Voice (C16) 28\n\nDeck\n4 Lightning Bolt (STA) 42\n1 Fire /// Ice (UMA) 225\n\nSideboard\n2 Negate (M20) 59');
    expect(r.unparsed).toEqual([]);
    expect(r.lines.map((l) => [l.name, l.qty, l.zone])).toEqual([
      ["Atraxa, Praetors' Voice", 1, 'commander'], ['Lightning Bolt', 4, 'main'], ['Fire // Ice', 1, 'main'], ['Negate', 2, 'side'],
    ]);
  });
  it('Archidekt: Kategorien -> Zone/Tags, ^Foil^, Typkategorien ignoriert', () => {
    const r = parseDeckList('1x Atraxa, Praetors\' Voice (c16) 28 [Commander{top}]\n1x Sol Ring (c21) 263 [Ramp,Artifact] ^Foil^\n2x Naturalize (m19) 190 [Sideboard]\n1x Brainstorm (mmq) 61 [Maybeboard]\n1x Island (m20) 268');
    expect(r.unparsed).toEqual([]);
    expect(r.lines.map((l) => [l.name, l.zone, l.finish, l.tags])).toEqual([
      ["Atraxa, Praetors' Voice", 'commander', 'nonfoil', []],
      ['Sol Ring', 'main', 'foil', ['Ramp']],
      ['Naturalize', 'side', 'nonfoil', []],
      ['Brainstorm', 'maybe', 'nonfoil', []],
      ['Island', 'main', 'nonfoil', []],
    ]);
  });
  it('führt Tags beim Zusammenfassen zusammen', () => {
    const r = parseDeckList('1x Sol Ring [Ramp]\n1x Sol Ring [Mana]');
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toMatchObject({ qty: 2, tags: ['Ramp', 'Mana'] });
  });
});
