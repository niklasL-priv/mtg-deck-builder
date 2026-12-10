import { useCallback, useEffect, useRef, useState } from 'react';
import { describeError, getCollection, isAbortError } from '../api/scryfall';
import { refreshCards } from '../lib/deckOps';
import { makeSnapshot } from '../lib/priceHistory';
import { useDecks } from './useDecks';
import { usePriceHistory } from './usePriceHistory';

export interface RefreshState {
  busy: { done: number; total: number } | null;
  message: { text: string; error: boolean } | null;
}

/** Lädt alle Karten des aktiven Decks frisch über /cards/collection (Preise, Legalitäten, Finishes). */
export function useRefreshCards() {
  const { activeDeck, updateCards } = useDecks();
  const history = usePriceHistory();
  const [state, setState] = useState<RefreshState>({ busy: null, message: null });
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), [activeDeck.id]);

  const refresh = useCallback(async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    const entries = [...activeDeck.commander, ...activeDeck.main, ...activeDeck.side, ...activeDeck.maybe];
    const ids = [...new Set(entries.map((e) => e.card.id))].map((id) => ({ id }));
    setState({ busy: { done: 0, total: ids.length }, message: null });
    try {
      const res = await getCollection(ids, {
        signal: ctrl.signal,
        fresh: true,
        onProgress: (done, total) => setState({ busy: { done, total }, message: null }),
      });
      updateCards(res.cards);
      // Preisstand für den Verlauf speichern (mit den frisch geladenen Daten berechnet)
      const now = Date.now();
      history.record(activeDeck.id, makeSnapshot(refreshCards(activeDeck, new Map(res.cards.map((c) => [c.id, c])), now), now));
      const miss = res.notFound.length;
      setState({
        busy: null,
        message: { text: miss > 0 ? `Karten aktualisiert, ${miss} nicht gefunden.` : 'Karten und Preise aktualisiert.', error: miss > 0 },
      });
    } catch (e) {
      setState({ busy: null, message: isAbortError(e) ? null : { text: describeError(e), error: true } });
    }
  }, [activeDeck, updateCards, history]);

  const cancel = useCallback(() => abort.current?.abort(), []);
  return { ...state, refresh, cancel, hasCards: activeDeck.main.length + activeDeck.side.length + activeDeck.commander.length + activeDeck.maybe.length > 0 };
}
