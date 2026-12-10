import { describe, expect, it } from 'vitest';
import { isStale, STALE_PRICE_MS } from './pwa';

describe('isStale', () => {
  it('markiert Preise nach 7 Tagen', () => {
    const now = 10 * STALE_PRICE_MS;
    expect(isStale(now - STALE_PRICE_MS + 1, now)).toBe(false);
    expect(isStale(now - STALE_PRICE_MS - 1, now)).toBe(true);
  });
  it('ignoriert unbekannten Zeitstempel (0)', () => expect(isStale(0, 1e12)).toBe(false));
});
