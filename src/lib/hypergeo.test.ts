import { describe, expect, it } from 'vitest';
import { cardsSeen, hypergeoAtLeast, hypergeoPmf } from './hypergeo';

// Referenzwert unabhängig berechnet: P(X>=1) = 1 - C(56,7)/C(60,7)
function choose(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** Unabhängige Referenz über Binomialkoeffizienten (ohne Logarithmen). */
function refAtLeast(N: number, K: number, n: number, k: number): number {
  let s = 0;
  for (let i = k; i <= Math.min(K, n); i++) s += (choose(K, i) * choose(N - K, n - i)) / choose(N, n);
  return s;
}

describe('Hypergeometrische Verteilung', () => {
  it('Beispiel: mind. 1 von 4 Kopien in 7 Karten (60er Deck)', () => {
    const expected = 1 - choose(56, 7) / choose(60, 7);
    expect(hypergeoAtLeast(60, 4, 7, 1)).toBeCloseTo(expected, 10);
    expect(hypergeoAtLeast(60, 4, 7, 1)).toBeCloseTo(0.3995, 3);
  });
  it('PMF summiert zu 1', () => {
    let s = 0;
    for (let k = 0; k <= 17; k++) s += hypergeoPmf(60, 17, 10, k);
    expect(s).toBeCloseTo(1, 10);
  });
  it('Randfälle', () => {
    expect(hypergeoAtLeast(60, 4, 7, 0)).toBe(1);
    expect(hypergeoAtLeast(60, 0, 7, 1)).toBe(0);
    expect(hypergeoAtLeast(60, 4, 7, 5)).toBe(0); // mehr als K unmöglich
    expect(hypergeoAtLeast(10, 10, 5, 5)).toBeCloseTo(1, 10);
    expect(hypergeoAtLeast(60, 24, 60, 24)).toBeCloseTo(1, 10);
    expect(hypergeoPmf(60, 4, 70, 1)).toBe(0); // n > N
  });
  it('mehr Karten gesehen = höhere Wahrscheinlichkeit', () => {
    const p = (n: number) => hypergeoAtLeast(60, 24, n, 3);
    expect(p(10)).toBeGreaterThan(p(7));
    expect(p(7)).toBeCloseTo(refAtLeast(60, 24, 7, 3), 10);
  });
  it('Commander (99 Karten, 10 Ramp) bis Zug 4 auf dem Spiel', () => {
    expect(cardsSeen(4, true)).toBe(10);
    expect(hypergeoAtLeast(99, 10, 10, 2)).toBeCloseTo(refAtLeast(99, 10, 10, 2), 10);
  });
  it('cardsSeen: auf dem Spiel kein Zug-1-Draw', () => {
    expect(cardsSeen(1, true)).toBe(7);
    expect(cardsSeen(1, false)).toBe(8);
    expect(cardsSeen(0, true)).toBe(7);
  });
});
