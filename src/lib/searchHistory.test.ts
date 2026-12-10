import { describe, expect, it } from 'vitest';
import { emptyFilters } from './queryBuilder';
import { HISTORY_LIMIT, pushHistory, searchLabel } from './searchHistory';

const f = (text: string) => ({ ...emptyFilters, text });

describe('searchHistory', () => {
  it('neueste zuerst, Duplikate wandern nach vorn', () => {
    let h = pushHistory([], f('a'));
    h = pushHistory(h, f('b'));
    h = pushHistory(h, f('a'));
    expect(h.map((x) => x.text)).toEqual(['a', 'b']);
  });
  it('begrenzt die Länge', () => {
    let h: ReturnType<typeof pushHistory> = [];
    for (let i = 0; i < 40; i++) h = pushHistory(h, f(`q${i}`));
    expect(h).toHaveLength(HISTORY_LIMIT);
    expect(h[0]?.text).toBe('q39');
  });
  it('Label', () => {
    expect(searchLabel({ ...f('bolt'), order: 'eur' })).toBe('bolt · eur');
    expect(searchLabel(emptyFilters)).toBe('(leer) · name');
  });
});
