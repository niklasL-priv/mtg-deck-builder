import { describe, expect, it } from 'vitest';
import type { Card } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { colorPips, countCards, groupEntries, manaCurve, typeGroup } from './deckStats';

const e = (name: string, type_line: string, cmc: number, mana_cost: string, qty = 1): DeckEntry => ({
  card: { id: name, name, set: 's', set_name: 's', collector_number: '1', rarity: 'common', layout: 'normal',
    cmc, type_line, mana_cost, prices: { eur: null, eur_foil: null } } as Card,
  qty, finish: 'nonfoil', tags: [], fetchedAt: 0,
});

describe('typeGroup', () => {
  it('ordnet Typzeilen zu', () => {
    expect(typeGroup('Artifact Creature — Golem')).toBe('creature');
    expect(typeGroup('Basic Land — Island')).toBe('land');
    expect(typeGroup('Artifact Land')).toBe('land');
    expect(typeGroup('Legendary Planeswalker — Jace')).toBe('planeswalker');
    expect(typeGroup('Instant')).toBe('instant');
    expect(typeGroup('Enchantment — Aura')).toBe('enchantment');
    expect(typeGroup('Battle — Siege')).toBe('other');
  });
});

describe('Deck-Statistik', () => {
  const entries = [
    e('Bolt', 'Instant', 1, '{R}', 4),
    e('Goblin', 'Creature — Goblin', 2, '{1}{R}', 3),
    e('Titan', 'Creature — Giant', 8, '{6}{R}{R}', 1),
    e('Mountain', 'Basic Land — Mountain', 0, '', 20),
    e('Ice', 'Instant // Instant', 2, '{1}{U}/{R/U}', 1),
  ];
  it('gruppiert in fester Reihenfolge, sortiert nach CMC', () => {
    const g = groupEntries(entries);
    expect(g.map((x) => x.group)).toEqual(['creature', 'instant', 'land']);
    expect(g[0]?.entries.map((x) => x.card.name)).toEqual(['Goblin', 'Titan']);
    expect(g[1]?.count).toBe(5);
  });
  it('zählt Karten', () => expect(countCards(entries)).toBe(29));
  it('Manakurve ohne Länder, 7+ gebündelt', () => {
    expect(manaCurve(entries)).toEqual([0, 4, 4, 0, 0, 0, 0, 1]);
  });
  it('Farbsymbole inkl. Hybrid', () => {
    expect(colorPips(entries)).toEqual({ W: 0, U: 2, B: 0, R: 4 + 3 + 2 + 1, G: 0 });
  });
});
