import { describe, expect, it } from 'vitest';
import type { Card } from '../types/scryfall';
import { HISTORY_LIMIT, deckReducer, emptyZones, type Action, type State } from './useDecks';

const card = (id: string, extra: Partial<Card> = {}): Card => ({
  id, name: id, set: 's', set_name: 's', collector_number: '1', rarity: 'common', layout: 'normal', cmc: 1,
  prices: { eur: null, eur_foil: null }, ...extra,
});
const start = (): State => ({
  decks: [{ id: 'd', name: 'D', format: 'freeform', ...emptyZones(), createdAt: 0, updatedAt: 0 }],
  activeId: 'd', history: {},
});
const run = (s: State, ...actions: Action[]) => actions.reduce(deckReducer, s);
const add = (id: string): Action => ({ type: 'add', zone: 'main', card: card(id), qty: 1, at: 1 });
const names = (s: State) => s.decks[0]?.main.map((e) => e.card.id);

describe('Undo/Redo', () => {
  it('macht Änderungen rückgängig und stellt sie wieder her', () => {
    let s = run(start(), add('a'), add('b'), { type: 'setQty', zone: 'main', cardId: 'a', qty: 3 });
    expect(s.decks[0]?.main[0]?.qty).toBe(3);
    s = run(s, { type: 'undo' });
    expect(s.decks[0]?.main[0]?.qty).toBe(1);
    s = run(s, { type: 'undo' }, { type: 'undo' });
    expect(names(s)).toEqual([]);
    s = run(s, { type: 'undo' }); // nichts mehr da
    expect(names(s)).toEqual([]);
    s = run(s, { type: 'redo' }, { type: 'redo' });
    expect(names(s)).toEqual(['a', 'b']);
  });
  it('neue Änderung verwirft die Redo-Historie', () => {
    const s = run(start(), add('a'), { type: 'undo' }, add('b'), { type: 'redo' });
    expect(names(s)).toEqual(['b']);
  });
  it('begrenzt die Historie, mindestens 50 Schritte', () => {
    expect(HISTORY_LIMIT).toBeGreaterThanOrEqual(50);
    let s = start();
    for (let i = 0; i < 120; i++) s = run(s, add(`c${i}`));
    expect(s.history['d']?.past.length).toBe(HISTORY_LIMIT);
    for (let i = 0; i < 60; i++) s = run(s, { type: 'undo' });
    expect(names(s)?.length).toBe(60);
  });
  it('Mehrfach-Ersetzung ist ein einziger Schritt', () => {
    let s = run(start(), add('a'), add('b'));
    s = run(s, { type: 'replace', at: 2, items: [{ zone: 'main', oldId: 'a', card: card('a2') }, { zone: 'main', oldId: 'b', card: card('b2') }] });
    expect(names(s)).toEqual(['a2', 'b2']);
    expect(names(run(s, { type: 'undo' }))).toEqual(['a', 'b']);
  });
  it('Datenaktualisierung ist kein Schritt und überschreibt Undo-Stände mit frischen Preisen', () => {
    let s = run(start(), add('a'), add('b'));
    s = run(s, { type: 'updateCards', at: 9, cards: [card('a', { prices: { eur: '5', eur_foil: null } })] });
    s = run(s, { type: 'undo' });
    expect(s.decks[0]?.main[0]?.card.prices.eur).toBe('5');
  });
  it('Format, Umbenennen, Verschieben und Finish sind undo-bar; Drucktausch passt den Finish an', () => {
    let s = run(start(), { type: 'add', zone: 'main', card: card('a', { finishes: ['nonfoil', 'foil'] }), qty: 1, at: 1 });
    s = run(s, { type: 'setFinish', zone: 'main', cardId: 'a', finish: 'foil' }, { type: 'setFormat', format: 'modern' }, { type: 'move', from: 'main', to: 'maybe', cardId: 'a' });
    expect(s.decks[0]?.maybe).toHaveLength(1);
    s = run(s, { type: 'undo' });
    expect(s.decks[0]?.main).toHaveLength(1);
    s = run(s, { type: 'undo' });
    expect(s.decks[0]?.format).toBe('freeform');
    s = run(s, { type: 'redo' }, { type: 'redo' }, { type: 'replace', at: 3, items: [{ zone: 'maybe', oldId: 'a', card: card('a-nofoil-only', { finishes: ['nonfoil'] }) }] });
    expect(s.decks[0]?.maybe[0]?.finish).toBe('nonfoil');
  });
  it('führt gleiche Drucke beim Ersetzen zusammen', () => {
    const s = run(start(), add('a'), add('b'), { type: 'replace', at: 2, items: [{ zone: 'main', oldId: 'a', card: card('b') }] });
    expect(s.decks[0]?.main.map((e) => [e.card.id, e.qty])).toEqual([['b', 2]]);
  });
});
