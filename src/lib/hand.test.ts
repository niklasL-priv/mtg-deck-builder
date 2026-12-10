import { describe, expect, it } from 'vitest';
import { draw, keep, mulligan, newGame, putOnBottom, seededRng, shuffle } from './hand';

const deck = Array.from({ length: 60 }, (_, i) => i);
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe('shuffle', () => {
  it('ist eine Permutation und verändert die Eingabe nicht', () => {
    const copy = [...deck];
    const s = shuffle(deck, seededRng(1));
    expect(deck).toEqual(copy);
    expect(sorted(s)).toEqual(copy);
    expect(s).not.toEqual(copy);
  });
  it('ist mit Seed reproduzierbar', () => {
    expect(shuffle(deck, seededRng(7))).toEqual(shuffle(deck, seededRng(7)));
  });
  it('ist ungefähr gleichverteilt (Position der Karte 0)', () => {
    const rng = seededRng(42);
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < 20000; i++) counts[shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rng).indexOf(0)]!++;
    for (const c of counts) expect(c).toBeGreaterThan(1800), expect(c).toBeLessThan(2200);
  });
});

describe('Starthand und London-Mulligan', () => {
  it('7 Karten Hand, Rest in der Bibliothek', () => {
    const g = newGame(deck, seededRng(3));
    expect(g.hand).toHaveLength(7);
    expect(g.library).toHaveLength(53);
    expect(g.phase).toBe('choose');
    expect(sorted([...g.hand, ...g.library])).toEqual(deck);
  });
  it('ohne Mulligan geht es direkt ins Spiel', () => {
    expect(keep(newGame(deck, seededRng(3))).phase).toBe('playing');
  });
  it('Mulligan: wieder 7 ziehen, danach X Karten unter die Bibliothek legen', () => {
    const rng = seededRng(5);
    let g = newGame(deck, rng);
    g = mulligan(g, rng);
    g = mulligan(g, rng);
    expect(g.mulligans).toBe(2);
    expect(g.hand).toHaveLength(7);
    expect(g.library).toHaveLength(53);
    g = keep(g);
    expect(g.phase).toBe('bottom');
    expect(putOnBottom(g, [0])).toBe(g); // falsche Anzahl wird abgelehnt
    const bottomCards = [g.hand[1] as number, g.hand[4] as number];
    const done = putOnBottom(g, [1, 4]);
    expect(done.phase).toBe('playing');
    expect(done.hand).toHaveLength(5);
    expect(done.library).toHaveLength(55);
    expect(done.library.slice(-2)).toEqual(bottomCards);
    expect(sorted([...done.hand, ...done.library])).toEqual(deck);
  });
  it('Nachziehen nimmt die oberste Karte; unten gelegte Karten kommen zuletzt', () => {
    const rng = seededRng(9);
    let g = keep(newGame(deck, rng));
    const top = g.library[0];
    g = draw(g);
    expect(g.hand).toHaveLength(8);
    expect(g.hand[7]).toBe(top);
    expect(g.library).toHaveLength(52);
  });
  it('Zustandsübergänge sind nur in der richtigen Phase erlaubt', () => {
    const g = keep(newGame(deck, seededRng(1)));
    expect(mulligan(g)).toBe(g);
    expect(draw(newGame(deck, seededRng(1)))).toEqual(newGame(deck, seededRng(1)));
  });
  it('Mulligan ist begrenzt, leere Bibliothek zieht nicht', () => {
    const rng = seededRng(2);
    let g = newGame(deck, rng);
    for (let i = 0; i < 10; i++) g = mulligan(g, rng);
    expect(g.mulligans).toBe(6);
    const tiny = keep(newGame([1, 2, 3, 4, 5, 6, 7], rng));
    expect(draw(tiny)).toBe(tiny);
  });
});
