import type { Deck, DeckEntry } from '../types/deck';
import type { Card } from '../types/scryfall';
import { FORMAT_RULES } from './formatRules';

export type Severity = 'error' | 'warning';

export interface Violation {
  id: string;
  severity: Severity;
  message: string;
  /** Betroffene Karten (Scryfall-IDs der Drucke) für die Markierung in der Deckliste */
  cardIds: string[];
}

export interface ValidationResult {
  status: 'ok' | 'warning' | 'error';
  violations: Violation[];
  byCard: Map<string, Violation[]>;
}

type ValidatedDeck = Pick<Deck, 'format' | 'main' | 'side' | 'commander'>;

const sum = (entries: DeckEntry[]) => entries.reduce((n, e) => n + e.qty, 0);
const isBasicLand = (c: Card) => /\bBasic\b.*\bLand\b/.test(c.type_line ?? '');
const idsOf = (entries: DeckEntry[]) => entries.map((e) => e.card.id);

export function isLegendaryCreatureLike(c: Card): boolean {
  const t = c.type_line ?? '';
  return /Legendary/.test(t) && /(Creature|Vehicle|Spacecraft)/.test(t.split('//')[0] ?? t);
}

export function canBeCommander(c: Card): boolean {
  return isLegendaryCreatureLike(c) || c.rules?.canBeCommander === true;
}

const isBackground = (c: Card) => /\bBackground\b/.test(c.type_line ?? '');

/** Dürfen diese beiden Karten zusammen Commander sein (Partner, Partner with, Background, Friends forever)? */
export function validPair(a: Card, b: Card): boolean {
  const ra = a.rules ?? {};
  const rb = b.rules ?? {};
  if (ra.partnerWith || rb.partnerWith) {
    const norm = (s: string) => s.toLowerCase();
    return ra.partnerWith !== undefined && rb.partnerWith !== undefined &&
      norm(ra.partnerWith) === norm(b.name) && norm(rb.partnerWith) === norm(a.name);
  }
  if (ra.partnerGroup !== undefined && rb.partnerGroup !== undefined && ra.partnerGroup === rb.partnerGroup) return true;
  if (ra.friendsForever && rb.friendsForever) return true;
  if (ra.chooseBackground && isBackground(b)) return true;
  if (rb.chooseBackground && isBackground(a)) return true;
  return false;
}

export function validateDeck(deck: ValidatedDeck): ValidationResult {
  const rule = FORMAT_RULES[deck.format];
  const violations: Violation[] = [];
  const add = (v: Violation) => violations.push(v);
  const all = [...deck.commander, ...deck.main, ...deck.side];

  // --- Größe ---------------------------------------------------------------
  const mainCount = sum(deck.main);
  if (rule.exactTotal !== undefined) {
    const total = mainCount + sum(deck.commander);
    if (total !== rule.exactTotal) {
      add({ id: 'size', severity: 'error', cardIds: [], message: `Deckgröße: ${total} Karten inkl. Commander (genau ${rule.exactTotal} nötig).` });
    }
  } else if (mainCount < rule.minMain) {
    add({ id: 'size', severity: 'error', cardIds: [], message: `Main enthält ${mainCount} Karten (mindestens ${rule.minMain} nötig).` });
  }
  const sideCount = sum(deck.side);
  if (rule.maxSide !== undefined && sideCount > rule.maxSide) {
    add({
      id: 'side', severity: 'error', cardIds: idsOf(deck.side),
      message: rule.maxSide === 0 ? 'Commander erlaubt kein Sideboard.' : `Sideboard hat ${sideCount} Karten (maximal ${rule.maxSide}).`,
    });
  }

  // --- Kopien je Kartenname ---------------------------------------------------
  const byName = new Map<string, DeckEntry[]>();
  for (const e of all) byName.set(e.card.name, [...(byName.get(e.card.name) ?? []), e]);
  for (const [name, entries] of byName) {
    const card = entries[0]?.card;
    if (!card || isBasicLand(card) || card.rules?.anyNumber) continue;
    const qty = sum(entries);
    const restricted = rule.legalityKey !== undefined && card.legalities?.[rule.legalityKey] === 'restricted';
    let limit = rule.maxCopies;
    if (limit !== undefined && card.rules?.maxCopies !== undefined) limit = Math.max(limit, card.rules.maxCopies);
    if (restricted) limit = 1;
    if (limit !== undefined && qty > limit) {
      add({
        id: `copies:${name}`, severity: 'error', cardIds: idsOf(entries),
        message: `${name}: ${qty} Kopien (${restricted ? 'eingeschränkt, ' : ''}maximal ${limit}).`,
      });
    }
  }

  // --- Legalität -------------------------------------------------------------
  if (rule.legalityKey) {
    const key = rule.legalityKey;
    const unknown: DeckEntry[] = [];
    const seen = new Set<string>();
    for (const e of all) {
      if (seen.has(e.card.name)) continue;
      seen.add(e.card.name);
      const status = e.card.legalities?.[key];
      if (status === undefined) unknown.push(e);
      else if (status === 'banned') add({ id: `banned:${e.card.name}`, severity: 'error', cardIds: idsOf(all.filter((x) => x.card.name === e.card.name)), message: `${e.card.name} ist in ${rule.label} gebannt.` });
      else if (status === 'not_legal') add({ id: `illegal:${e.card.name}`, severity: 'error', cardIds: idsOf(all.filter((x) => x.card.name === e.card.name)), message: `${e.card.name} ist in ${rule.label} nicht legal.` });
    }
    if (unknown.length > 0) {
      add({
        id: 'unknown-legality', severity: 'warning', cardIds: idsOf(unknown),
        message: `Legalität unbekannt bei ${unknown.length} Karte(n): Kartendaten sind veraltet („Kartendaten nachladen“).`,
      });
    }
  }

  // --- Commander -------------------------------------------------------------
  if (rule.commander) {
    const cmds = deck.commander;
    const cmdCount = sum(cmds);
    if (cmdCount === 0) {
      add({ id: 'no-commander', severity: 'error', cardIds: [], message: 'Kein Commander gewählt.' });
    } else if (cmdCount > 2 || cmds.length > 2) {
      add({ id: 'too-many-commanders', severity: 'error', cardIds: idsOf(cmds), message: 'Höchstens zwei Commander (Partner/Background) erlaubt.' });
    } else if (cmds.length === 2) {
      const [a, b] = [cmds[0]?.card, cmds[1]?.card];
      if (a && b && !validPair(a, b)) {
        add({ id: 'bad-pair', severity: 'error', cardIds: idsOf(cmds), message: `${a.name} und ${b.name} können nicht zusammen Commander sein (kein passendes Partner/Background).` });
      } else if (a && b) {
        for (const c of [a, b]) {
          if (!canBeCommander(c) && !isBackground(c)) add({ id: `not-commander:${c.name}`, severity: 'error', cardIds: [c.id], message: `${c.name} kann nicht Commander sein.` });
        }
      }
    } else if (cmds[0]) {
      const c = cmds[0].card;
      if (cmds[0].qty > 1) add({ id: 'cmd-qty', severity: 'error', cardIds: [c.id], message: `${c.name}: nur 1 Kopie als Commander.` });
      if (!canBeCommander(c)) add({ id: `not-commander:${c.name}`, severity: 'error', cardIds: [c.id], message: `${c.name} ist weder legendäre Kreatur noch „can be your commander“.` });
    }

    if (cmds.length > 0) {
      const identity = new Set(cmds.flatMap((e) => e.card.color_identity ?? []));
      const offenders = new Map<string, DeckEntry[]>();
      for (const e of deck.main) {
        if ((e.card.color_identity ?? []).some((c) => !identity.has(c))) {
          offenders.set(e.card.name, [...(offenders.get(e.card.name) ?? []), e]);
        }
      }
      for (const [name, entries] of offenders) {
        add({ id: `identity:${name}`, severity: 'error', cardIds: idsOf(entries), message: `${name}: Farbidentität passt nicht zum Commander.` });
      }
    }
  }

  const byCard = new Map<string, Violation[]>();
  for (const v of violations) for (const id of v.cardIds) byCard.set(id, [...(byCard.get(id) ?? []), v]);
  const status = violations.some((v) => v.severity === 'error') ? 'error' : violations.length > 0 ? 'warning' : 'ok';
  return { status, violations, byCard };
}
