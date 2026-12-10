import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, migrate, toDecks } from './migrate';

const v1Card = { id: 'c1', name: 'Bolt', prices: { eur: '1', eur_foil: null } };
const v1 = {
  version: 1,
  activeId: 'd1',
  decks: [{
    id: 'd1', name: 'Altes Deck', createdAt: 1, updatedAt: 2,
    main: [{ card: v1Card, qty: 4, foil: true, fetchedAt: 5 }, { card: { ...v1Card, id: 'c2' }, qty: 1, foil: false, fetchedAt: 5 }],
    side: [], commander: [],
  }],
};

describe('migrate', () => {
  it('migriert Prototyp-Decks (v1 -> aktuell) ohne Datenverlust', () => {
    const m = migrate(v1);
    expect(m?.version).toBe(SCHEMA_VERSION);
    const [deck] = toDecks(m!);
    expect(deck?.name).toBe('Altes Deck');
    expect(deck?.format).toBe('freeform');
    expect(deck?.maybe).toEqual([]);
    expect(deck?.main.map((x) => [x.card.id, x.qty, x.finish, x.tags])).toEqual([['c1', 4, 'foil', []], ['c2', 1, 'nonfoil', []]]);
  });
  it('lässt aktuelle Daten unverändert durch', () => {
    const cur = { version: SCHEMA_VERSION, decks: [{ id: 'x', name: 'N', format: 'modern', main: [], side: [], commander: [], maybe: [] }] };
    expect(toDecks(migrate(cur)!)[0]?.format).toBe('modern');
  });
  it('lehnt Müll und zu neue Versionen ab', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate({ version: 1 })).toBeNull();
    expect(migrate({ version: 99, decks: [] })).toBeNull();
  });
  it('verwirft kaputte Einträge, repariert unbekannte Werte', () => {
    const m = migrate({ version: 2, decks: [{ id: 'a', format: 'bogus', main: [{ card: { id: 'k' }, qty: 0 }, { card: { id: 'k' }, qty: 2, finish: 'weird' }] }, 'junk'] });
    const decks = toDecks(m!);
    expect(decks).toHaveLength(1);
    expect(decks[0]?.format).toBe('freeform');
    expect(decks[0]?.main).toHaveLength(1);
    expect(decks[0]?.main[0]?.finish).toBe('nonfoil');
  });
});
