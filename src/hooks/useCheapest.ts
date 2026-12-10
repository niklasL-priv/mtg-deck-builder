import { useCallback } from 'react';
import { describeError, getPrints, isAbortError } from '../api/scryfall';
import { cheapestPrint, unitPrice } from '../lib/price';
import type { DeckEntry, Zone } from '../types/deck';
import type { Card } from '../types/scryfall';
import { useDecks, type Replacement } from './useDecks';

export type CheapestOutcome =
  | { kind: 'replaced'; from: Card; to: Card; saving: number }
  | { kind: 'already' }
  | { kind: 'noPrice' }
  | { kind: 'error'; message: string };

export interface DeckCheapestSummary {
  replaced: number;
  unchanged: number;
  noPrice: number;
  errors: number;
  /** Ersparnis in EUR (Summe über Stückzahlen) */
  saving: number;
  cancelled: boolean;
}

/** "Günstigste Version": lädt alle Drucke (`unique:prints order:eur`) und stellt um. */
export function useCheapest() {
  const { replaceMany, activeDeck } = useDecks();

  const forEntry = useCallback(
    async (
      zone: Zone,
      entry: DeckEntry,
      signal?: AbortSignal,
      printsCache?: Map<string, Card[]>,
      apply = true,
    ): Promise<CheapestOutcome> => {
      try {
        let prints = printsCache?.get(entry.card.name);
        if (!prints) {
          prints = await getPrints(entry.card.name, signal);
          printsCache?.set(entry.card.name, prints);
        }
        const best = cheapestPrint(prints, entry.finish);
        if (!best) return { kind: 'noPrice' };
        const oldP = unitPrice(entry.card, entry.finish)?.value;
        const newP = unitPrice(best, entry.finish)?.value ?? 0;
        if (best.id === entry.card.id || (oldP !== undefined && oldP <= newP)) {
          // Aktuellen Druck mit frischen Preisdaten behalten, wenn er nicht teurer ist.
          return { kind: 'already' };
        }
        if (apply) replaceMany([{ zone, oldId: entry.card.id, card: best }]);
        return { kind: 'replaced', from: entry.card, to: best, saving: Math.max(0, ((oldP ?? newP) - newP) * entry.qty) };
      } catch (e) {
        if (isAbortError(e)) throw e;
        return { kind: 'error', message: describeError(e) };
      }
    },
    [replaceMany],
  );

  const forDeck = useCallback(
    async (onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<DeckCheapestSummary> => {
      const jobs: { zone: Zone; entry: DeckEntry }[] = (['commander', 'main', 'side'] as const).flatMap((zone) =>
        activeDeck[zone].map((entry) => ({ zone, entry })),
      );
      const cache = new Map<string, Card[]>();
      const replacements: Replacement[] = [];
      const summary: DeckCheapestSummary = { replaced: 0, unchanged: 0, noPrice: 0, errors: 0, saving: 0, cancelled: false };
      onProgress(0, jobs.length);
      for (const [i, job] of jobs.entries()) {
        try {
          const r = await forEntry(job.zone, job.entry, signal, cache, false);
          if (r.kind === 'replaced') {
            replacements.push({ zone: job.zone, oldId: job.entry.card.id, card: r.to });
            summary.replaced++;
            summary.saving += r.saving;
          } else if (r.kind === 'already') summary.unchanged++;
          else if (r.kind === 'noPrice') summary.noPrice++;
          else summary.errors++;
        } catch (e) {
          if (isAbortError(e)) {
            summary.cancelled = true;
            break;
          }
          throw e;
        }
        onProgress(i + 1, jobs.length);
      }
      replaceMany(replacements); // ein einziger Undo-Schritt
      return summary;
    },
    [activeDeck, forEntry, replaceMany],
  );

  return { forEntry, forDeck };
}
