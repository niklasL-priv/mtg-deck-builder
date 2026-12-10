import { describe, expect, it } from 'vitest';
import type { Card, CardRules } from '../types/scryfall';
import type { DeckEntry, FormatId } from '../types/deck';
import { deriveRules } from './cardUtils';
import { validateDeck, validPair } from './validation';

const card = (name: string, extra: Partial<Card> = {}): Card => ({
  id: `id-${name}`, name, set: 's', set_name: 'S', collector_number: '1', rarity: 'common', layout: 'normal',
  cmc: 1, type_line: 'Instant', color_identity: [], prices: { eur: null, eur_foil: null },
  legalities: { modern: 'legal', vintage: 'legal', commander: 'legal', standard: 'legal' }, ...extra,
});
const e = (c: Card, qty = 1): DeckEntry => ({ card: c, qty, finish: 'nonfoil', tags: [], fetchedAt: 0 });
const island = card('Island', { type_line: 'Basic Land — Island', color_identity: ['U'] });
const filler = (n: number) => e(island, n);
const deck = (format: FormatId, p: Partial<Record<'main' | 'side' | 'commander', DeckEntry[]>>) =>
  validateDeck({ format, main: p.main ?? [], side: p.side ?? [], commander: p.commander ?? [] });

describe('Format-Validierung (60 Karten)', () => {
  it('Akzeptanz: Modern mit 5 Bolt und einer gebannten Karte = genau zwei Verstöße', () => {
    const bolt = card('Lightning Bolt', { color_identity: ['R'] });
    const banned = card('Mox Opal', { legalities: { modern: 'banned' } });
    const r = deck('modern', { main: [e(bolt, 5), e(banned, 1), filler(54)] });
    expect(r.violations.map((v) => v.id).sort()).toEqual(['banned:Mox Opal', 'copies:Lightning Bolt']);
    expect(r.status).toBe('error');
    expect(r.byCard.get(bolt.id)).toHaveLength(1);
  });
  it('gültiges Deck ist ok', () => {
    expect(deck('modern', { main: [e(card('Bolt'), 4), filler(56)] }).status).toBe('ok');
  });
  it('zu wenige Karten und zu großes Sideboard', () => {
    const r = deck('modern', { main: [filler(40)], side: [e(card('X'), 4), e(card('Y'), 4), e(card('Z'), 4), e(card('W'), 4)] });
    expect(r.violations.map((v) => v.id)).toEqual(['size', 'side']);
  });
  it('Kopien zählen über Main und Sideboard', () => {
    const b = card('Bolt');
    expect(deck('modern', { main: [e(b, 3), filler(57)], side: [e(b, 2)] }).violations.map((v) => v.id)).toEqual(['copies:Bolt']);
  });
  it('Ausnahmen: Standardländer, any number, up to seven', () => {
    const rats = card('Relentless Rats', { rules: { anyNumber: true } });
    const dwarves = card('Seven Dwarves', { rules: { maxCopies: 7 } });
    const snow = card('Snow-Covered Island', { type_line: 'Basic Snow Land — Island' });
    expect(deck('modern', { main: [e(rats, 20), e(dwarves, 7), e(snow, 33)] }).status).toBe('ok');
    expect(deck('modern', { main: [e(dwarves, 8), filler(52)] }).violations.map((v) => v.id)).toEqual(['copies:Seven Dwarves']);
  });
  it('Vintage: restricted = max. 1', () => {
    const r = card('Black Lotus', { legalities: { vintage: 'restricted' } });
    expect(deck('vintage', { main: [e(r, 1), filler(59)] }).status).toBe('ok');
    expect(deck('vintage', { main: [e(r, 2), filler(58)] }).violations[0]?.message).toContain('eingeschränkt');
  });
  it('nicht legal und unbekannte Legalität (veraltete Daten)', () => {
    const nl = card('Old', { legalities: { standard: 'not_legal' } });
    const stale = card('Stale', { legalities: undefined });
    const r = deck('standard', { main: [e(nl), e(stale), filler(58)] });
    expect(r.violations.map((v) => [v.id, v.severity])).toEqual([['illegal:Old', 'error'], ['unknown-legality', 'warning']]);
  });
  it('Freiform prüft nur 40 Karten', () => {
    expect(deck('freeform', { main: [e(card('Bolt'), 10), filler(30)] }).status).toBe('ok');
    expect(deck('freeform', { main: [filler(39)] }).violations[0]?.id).toBe('size');
  });
});

describe('Commander', () => {
  const cmdr = card('Atraxa', { type_line: 'Legendary Creature — Angel', color_identity: ['W', 'U', 'B', 'G'] });
  const wastes = card('Wastes', { type_line: 'Basic Land' });
  const rest = (n: number) => e(wastes, n);
  it('gültig: Commander + 99, Farbidentität ok', () => {
    expect(deck('commander', { commander: [e(cmdr)], main: [rest(99)] }).status).toBe('ok');
  });
  it('genau 100, kein Sideboard, Singleton', () => {
    const r = deck('commander', { commander: [e(cmdr)], main: [e(card('Sol Ring'), 2), rest(96)], side: [e(card('Naturalize'))] });
    expect(r.violations.map((v) => v.id).sort()).toEqual(['copies:Sol Ring', 'side', 'size']);
  });
  it('Farbidentität', () => {
    const red = card('Bolt', { color_identity: ['R'] });
    const r = deck('commander', { commander: [e(cmdr)], main: [e(red), rest(98)] });
    expect(r.violations.map((v) => v.id)).toEqual(['identity:Bolt']);
    expect(r.byCard.has(red.id)).toBe(true);
  });
  it('kein Commander / nicht commanderfähig', () => {
    expect(deck('commander', { main: [rest(99)] }).violations.map((v) => v.id)).toContain('no-commander');
    const bad = card('Bad', { type_line: 'Creature — Elf' });
    expect(deck('commander', { commander: [e(bad)], main: [rest(99)] }).violations.map((v) => v.id)).toContain('not-commander:Bad');
  });
  it('„can be your commander“', () => {
    const pw = card('Teferi', { type_line: 'Legendary Planeswalker', rules: { canBeCommander: true } });
    expect(deck('commander', { commander: [e(pw)], main: [rest(99)] }).status).toBe('ok');
  });
  it('Partner, Partner with, Background', () => {
    const a = card('Tymna', { type_line: 'Legendary Creature', rules: { partnerGroup: '' } });
    const b = card('Thrasios', { type_line: 'Legendary Creature', rules: { partnerGroup: '' } });
    expect(validPair(a, b)).toBe(true);
    const pa = card('Pako', { rules: { partnerWith: 'Haldan' } });
    const pb = card('Haldan', { rules: { partnerWith: 'Pako' } });
    expect(validPair(pa, pb)).toBe(true);
    expect(validPair(pa, a)).toBe(false);
    const hero = card('Hero', { type_line: 'Legendary Creature — Human', rules: { chooseBackground: true } });
    const bg = card('Acolyte', { type_line: 'Legendary Enchantment — Background' });
    expect(validPair(hero, bg)).toBe(true);
    expect(deck('commander', { commander: [e(hero), e(bg)], main: [rest(98)] }).status).toBe('ok');
    expect(deck('commander', { commander: [e(a), e(hero)], main: [rest(98)] }).violations.map((v) => v.id)).toContain('bad-pair');
  });
});

describe('deriveRules', () => {
  const r = (t: string): CardRules | undefined => deriveRules(t, '');
  it('erkennt Deckbau-Texte', () => {
    expect(r('A deck can have any number of cards named Relentless Rats.')).toEqual({ anyNumber: true });
    expect(r('A deck can have up to seven cards named Seven Dwarves.')).toEqual({ maxCopies: 7 });
    expect(r('Partner with Haldan, Avid Arcanist (When this creature enters, target player may put Haldan into their hand.)')).toEqual({ partnerWith: 'Haldan, Avid Arcanist' });
    expect(r('Lifelink\nPartner (You can have two commanders if both have partner.)')).toEqual({ partnerGroup: '' });
    expect(r('Partner—Survivors (You can have two...)')).toEqual({ partnerGroup: 'survivors' });
    expect(r('Choose a Background')).toEqual({ chooseBackground: true });
    expect(r('Teferi can be your commander.')).toEqual({ canBeCommander: true });
    expect(r('Flying')).toBeUndefined();
  });
});
