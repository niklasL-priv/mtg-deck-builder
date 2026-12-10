import type { Card } from './scryfall';

export type Zone = 'main' | 'side' | 'commander';

export interface DeckEntry {
  card: Card;
  qty: number;
  foil: boolean;
  /** Zeitpunkt (ms), zu dem die Kartendaten/Preise geladen wurden. */
  fetchedAt: number;
}

export interface Deck {
  id: string;
  name: string;
  main: DeckEntry[];
  side: DeckEntry[];
  commander: DeckEntry[];
  createdAt: number;
  updatedAt: number;
}
