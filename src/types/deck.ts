import type { Card, Finish } from './scryfall';

export type { Finish };

export type Zone = 'main' | 'side' | 'commander' | 'maybe';
export const ZONE_LIST: Zone[] = ['commander', 'main', 'side', 'maybe'];

export type FormatId =
  | 'standard' | 'pioneer' | 'modern' | 'legacy' | 'vintage' | 'pauper' | 'commander' | 'freeform';

export interface DeckEntry {
  card: Card;
  qty: number;
  finish: Finish;
  tags: string[];
  /** Zeitpunkt (ms), zu dem die Kartendaten/Preise geladen wurden. */
  fetchedAt: number;
}

export interface Deck {
  id: string;
  name: string;
  format: FormatId;
  main: DeckEntry[];
  side: DeckEntry[];
  commander: DeckEntry[];
  /** Maybeboard: zählt nicht zum Deck (keine Validierung, Statistik, Gesamtpreis). */
  maybe: DeckEntry[];
  createdAt: number;
  updatedAt: number;
}
