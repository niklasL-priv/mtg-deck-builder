import { describe, expect, it } from 'vitest';
import { buildQuery, buildSearch, colorClause, defaultSearchOptions, emptyFilters, type Filters } from './queryBuilder';

const f = (p: Partial<Filters>): Filters => ({ ...emptyFilters, ...p });

describe('buildQuery', () => {
  it('leere Filter -> leerer Query', () => {
    expect(buildQuery(emptyFilters)).toBe('');
  });
  it('Freitext bleibt unverändert', () => {
    expect(buildQuery(f({ text: '  lightning bolt ' }))).toBe('lightning bolt');
  });
  it('Farbmodi', () => {
    expect(buildQuery(f({ colors: ['W', 'U'], colorMode: 'exact' }))).toBe('c=wu');
    expect(buildQuery(f({ colors: ['U', 'W'], colorMode: 'contains' }))).toBe('c>=wu');
    expect(buildQuery(f({ colors: ['R', 'G'], colorMode: 'atMost' }))).toBe('c<=rg');
  });
  it('farblos allein, aber nie mit Farben gemischt', () => {
    expect(colorClause(['C'], 'exact')).toBe('c=c');
    expect(colorClause(['C', 'B'], 'exact')).toBe('c=b');
    expect(colorClause([], 'exact')).toBe('');
  });
  it('Typ: ein Token je Wort', () => {
    expect(buildQuery(f({ type: 'legendary creature' }))).toBe('t:legendary t:creature');
  });
  it('CMC mit Operator, ungültig wird ignoriert', () => {
    expect(buildQuery(f({ cmc: '3', cmcOp: '<=' }))).toBe('cmc<=3');
    expect(buildQuery(f({ cmc: '0' }))).toBe('cmc=0');
    expect(buildQuery(f({ cmc: 'abc' }))).toBe('');
    expect(buildQuery(f({ cmc: '-1' }))).toBe('');
  });
  it('Seltenheit: einzeln oder mit OR', () => {
    expect(buildQuery(f({ rarities: ['rare'] }))).toBe('r:rare');
    expect(buildQuery(f({ rarities: ['rare', 'mythic'] }))).toBe('(r:rare OR r:mythic)');
  });
  it('Format, Edition, Oracle-Text, Preis', () => {
    expect(buildQuery(f({ format: 'modern' }))).toBe('f:modern');
    expect(buildQuery(f({ set: 'MH3' }))).toBe('s:mh3');
    expect(buildQuery(f({ oracle: 'draw a card' }))).toBe('o:"draw a card"');
    expect(buildQuery(f({ oracle: 'flying' }))).toBe('o:flying');
    expect(buildQuery(f({ maxEur: '2,5' }))).toBe('eur<=2.5');
    expect(buildQuery(f({ maxEur: '' }))).toBe('');
  });
  it('Anführungszeichen im Oracle-Text werden entfernt', () => {
    expect(buildQuery(f({ oracle: 'say "hi"' }))).toBe('o:"say hi"');
  });
  it('kombiniert alles in fester Reihenfolge', () => {
    const q = buildQuery(f({
      text: 'goblin', colors: ['R'], colorMode: 'exact', type: 'creature', cmc: '2', cmcOp: '<=',
      rarities: ['common'], format: 'pauper', set: 'a25', oracle: 'haste', maxEur: '1',
    }));
    expect(q).toBe('goblin c=r t:creature cmc<=2 r:common f:pauper s:a25 o:haste eur<=1');
  });
  it('buildSearch liefert Sortierung', () => {
    expect(buildSearch(f({ text: 'x', order: 'eur' }))).toEqual({ q: 'x', order: 'eur', extras: '', base: 'x' });
  });
  it('Zusatzfilter: Format, Commander-Farbidentität, Sprache (abschaltbar)', () => {
    const ctx = { legalityKey: 'commander', commanderIdentity: ['U', 'W'] };
    const on = buildSearch(f({ text: 'draw' }), ctx, { ...defaultSearchOptions, lang: 'de' });
    expect(on.q).toBe('draw f:commander id<=wu lang:de');
    expect(on.extras).toBe('f:commander id<=wu lang:de');
    expect(on.base).toBe('draw');
    expect(buildSearch(f({ text: 'draw' }), ctx, { restrictFormat: false, restrictIdentity: false, lang: 'en' }).q).toBe('draw');
    expect(buildSearch(f({ text: 'draw' }), { legalityKey: 'modern' }, defaultSearchOptions).q).toBe('draw f:modern');
  });
  it('farblose Commander-Identität und fehlender Commander', () => {
    expect(buildSearch(f({ text: 'x' }), { commanderIdentity: [] }, defaultSearchOptions).q).toBe('x id<=c');
    expect(buildSearch(f({ text: 'x' }), { commanderIdentity: null }, defaultSearchOptions).q).toBe('x');
    expect(buildSearch(f({}), { legalityKey: 'modern' }, defaultSearchOptions).base).toBe('');
  });
});
