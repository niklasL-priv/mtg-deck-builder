import type { Deck, DeckEntry, Zone } from '../types/deck';
import type { Card } from '../types/scryfall';

export function mapZones(d: Deck, fn: (l: DeckEntry[], zone: Zone) => DeckEntry[]): Deck {
  return { ...d, main: fn(d.main, 'main'), side: fn(d.side, 'side'), commander: fn(d.commander, 'commander'), maybe: fn(d.maybe, 'maybe') };
}

/** Ersetzt Kartendaten (Preise, Legalitäten, …) per Scryfall-ID; `at` setzt den Stand-Zeitpunkt. */
export function refreshCards(d: Deck, byId: Map<string, Card>, at: number | null): Deck {
  return mapZones(d, (l) =>
    l.map((e) => {
      const c = byId.get(e.card.id);
      return c ? { ...e, card: c, fetchedAt: at ?? e.fetchedAt } : e;
    }),
  );
}

/** Karten, die tatsächlich zum Deck gehören (ohne Maybeboard). */
export const playedEntries = (d: Pick<Deck, 'commander' | 'main' | 'side'>): DeckEntry[] => [...d.commander, ...d.main, ...d.side];
