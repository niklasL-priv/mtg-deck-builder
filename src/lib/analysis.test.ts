import { describe, expect, it } from 'vitest';
import type { Card } from '../types/scryfall';
import type { DeckEntry } from '../types/deck';
import { averageCmc, colorSources, curveSplit, landCount, landVerdict, rarityDistribution, typeDistribution } from './analysis';
import { COMMANDER_TEMPLATES, matchTag, tagCounts, templateStatus, templatesFor } from './tags';

const e = (name: string, type_line: string, cmc: number, extra: Partial<Card> = {}, qty = 1, tags: string[] = []): DeckEntry => ({
  card: { id: name, name, set: 's', set_name: 's', collector_number: '1', rarity: 'common', layout: 'normal', cmc, type_line, prices: { eur: null, eur_foil: null }, ...extra },
  qty, finish: 'nonfoil', tags, fetchedAt: 0,
});
const deck = [
  e('Goblin', 'Creature — Goblin', 2, {}, 4),
  e('Bolt', 'Instant', 1, { rarity: 'uncommon' }, 4),
  e('Titan', 'Creature — Giant', 9, { rarity: 'mythic' }),
  e('Mountain', 'Basic Land — Mountain', 0, { produced_mana: ['R'] }, 10),
  e('Sol Ring', 'Artifact', 1, { produced_mana: ['C'] }, 1, ['Ramp']),
  e('Birds', 'Creature — Bird', 1, { produced_mana: ['W', 'U', 'B', 'R', 'G'] }, 2, ['ramp']),
  e('Tri-Land', 'Land', 0, { produced_mana: ['R', 'G'] }, 2),
];

describe('Statistik', () => {
  it('Kurve getrennt nach Kreaturen/Nicht-Kreaturen, ohne Länder, 7+ gebündelt', () => {
    const c = curveSplit(deck);
    expect(c.creatures).toEqual([0, 2, 4, 0, 0, 0, 0, 1]);
    expect(c.others).toEqual([0, 5, 0, 0, 0, 0, 0, 0]);
  });
  it('durchschnittliche Manakosten ohne Länder', () => {
    expect(averageCmc(deck)).toBeCloseTo((8 + 4 + 9 + 1 + 2) / 12);
    expect(averageCmc([e('L', 'Land', 0)])).toBeNull();
  });
  it('Farbquellen: Länder und andere Produzenten getrennt', () => {
    const { sources } = colorSources(deck);
    expect(sources.R).toEqual({ lands: 12, others: 2 });
    expect(sources.G).toEqual({ lands: 2, others: 2 });
    expect(sources.W).toEqual({ lands: 0, others: 2 });
  });
  it('Länderzahl, Verdikt, Typ- und Seltenheitsverteilung', () => {
    expect(landCount(deck)).toBe(12);
    expect(landVerdict(12, { min: 22, max: 26 })).toBe('low');
    expect(landVerdict(24, { min: 22, max: 26 })).toBe('ok');
    expect(landVerdict(30, { min: 22, max: 26 })).toBe('high');
    expect(typeDistribution(deck).map((r) => [r.key, r.count])).toEqual([['creature', 7], ['instant', 4], ['artifact', 1], ['land', 12]]);
    expect(rarityDistribution(deck).map((r) => [r.key, r.count])).toEqual([['common', 19], ['uncommon', 4], ['mythic', 1]]);
  });
});

describe('Tags', () => {
  it('zählt Tags case-insensitiv zusammen', () => {
    expect(tagCounts(deck)).toEqual([{ tag: 'Ramp', count: 3 }]);
    expect(matchTag(deck, 'RAMP')).toBe(3);
  });
  it('Vorlagen nur für Commander, Status gegen Richtwert', () => {
    expect(templatesFor('modern')).toEqual([]);
    expect(templatesFor('commander')).toBe(COMMANDER_TEMPLATES);
    const removal = COMMANDER_TEMPLATES.find((t) => t.tag === 'Removal')!;
    expect(templateStatus(3, removal)).toBe('below');
    expect(templateStatus(9, removal)).toBe('ok');
    expect(templateStatus(12, removal)).toBe('above');
  });
});
