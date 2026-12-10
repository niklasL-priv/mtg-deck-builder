import { describe, expect, it } from 'vitest';
import type { Deck } from '../types/deck';
import { applyRestore, createBackup, parseBackup, planRestore } from './backup';

const deck = (id: string, name: string, qty = 1): Deck => ({
  id, name, format: 'modern', createdAt: 1, updatedAt: 1, side: [], commander: [], maybe: [],
  main: [{ card: { id: 'c', name: 'Bolt', set: 's', set_name: 's', collector_number: '1', rarity: 'common', layout: 'normal', cmc: 1, prices: { eur: '1', eur_foil: null } }, qty, finish: 'foil', tags: ['x'], fetchedAt: 5 }],
});
let n = 0;
const nid = () => `new${++n}`;

describe('Backup', () => {
  it('Roundtrip: Decks und Sammlung bleiben erhalten', () => {
    const text = createBackup([deck('a', 'A')], [{ name: 'Sol Ring', qty: 2, set: 'c21' }], new Date('2026-01-01T00:00:00Z'));
    const r = parseBackup(text);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.decks).toEqual([deck('a', 'A')]);
      expect(r.items).toEqual([{ name: 'Sol Ring', qty: 2, set: 'c21', collectorNumber: undefined }]);
      expect(r.exportedAt).toBe('2026-01-01T00:00:00.000Z');
    }
  });
  it('lehnt fremde, kaputte und zu neue Dateien ab', () => {
    expect(parseBackup('kein json')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"other"}')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"mtg-deck-builder","schema":99,"decks":[]}')).toMatchObject({ ok: false, error: expect.stringContaining('neueren') });
    expect(parseBackup('{"app":"mtg-deck-builder","schema":2}')).toMatchObject({ ok: false });
  });
  it('migriert Backups aus Schema 1', () => {
    const v1 = { app: 'mtg-deck-builder', schema: 1, decks: [{ id: 'o', name: 'Alt', main: [{ card: { id: 'c' }, qty: 2, foil: true }], side: [], commander: [] }] };
    const r = parseBackup(JSON.stringify(v1));
    expect(r.ok && r.decks[0]?.main[0]?.finish).toBe('foil');
  });
  it('Plan: neu / gleich / Konflikt', () => {
    const cur = [deck('a', 'A'), deck('b', 'B')];
    const plan = planRestore(cur, [deck('a', 'A'), deck('b', 'B', 3), deck('c', 'C')]);
    expect(plan.map((p) => p.status)).toEqual(['same', 'conflict', 'new']);
  });
  it('Konfliktlösungen: überschreiben, als Kopie, überspringen; Standard = Kopie', () => {
    const cur = [deck('a', 'A'), deck('b', 'B')];
    const incoming = [deck('a', 'A', 5), deck('b', 'B', 7), deck('c', 'C')];
    const plan = planRestore(cur, incoming);
    const r = applyRestore(cur, plan, { a: 'overwrite', b: 'skip' }, nid);
    expect(r.map((d) => [d.id, d.main[0]?.qty])).toEqual([['a', 5], ['b', 1], ['c', 1]]);
    const copy = applyRestore(cur, plan, {}, nid);
    expect(copy.map((d) => d.name)).toEqual(['A', 'B', 'A (Backup)', 'B (Backup)', 'C']);
    expect(new Set(copy.map((d) => d.id)).size).toBe(5);
  });
});
