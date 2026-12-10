import { useCallback, useEffect, useRef, useState } from 'react';
import { describeError, isAbortError, searchCards } from '../api/scryfall';
import type { Card, SortOrder } from '../types/scryfall';

export interface SearchRequest {
  q: string;
  order: SortOrder;
}

export interface SearchState {
  cards: Card[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  /** Wurde seit dem Start (oder Reset) eine Suche ausgeführt? */
  searched: boolean;
}

const INITIAL: SearchState = {
  cards: [], total: 0, hasMore: false, loading: false, loadingMore: false, error: null, searched: false,
};

export function useCardSearch() {
  const [state, setState] = useState<SearchState>(INITIAL);
  const controller = useRef<AbortController | null>(null);
  const request = useRef<SearchRequest | null>(null);
  const page = useRef(1);
  const runId = useRef(0);

  useEffect(() => () => controller.current?.abort(), []);

  const search = useCallback((req: SearchRequest) => {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    const id = ++runId.current;
    request.current = req;
    page.current = 1;
    setState((s) => ({ ...s, cards: [], loading: true, loadingMore: false, error: null, searched: true, hasMore: false, total: 0 }));
    searchCards({ ...req, page: 1 }, ctrl.signal).then(
      (res) => {
        if (id !== runId.current) return;
        setState({ cards: res.cards, total: res.total, hasMore: res.hasMore, loading: false, loadingMore: false, error: null, searched: true });
      },
      (e: unknown) => {
        if (isAbortError(e) || id !== runId.current) return;
        setState((s) => ({ ...s, loading: false, error: describeError(e) }));
      },
    );
  }, []);

  const loadMore = useCallback(() => {
    const req = request.current;
    if (!req) return;
    const ctrl = controller.current ?? new AbortController();
    const id = runId.current;
    const nextPage = page.current + 1;
    setState((s) => ({ ...s, loadingMore: true, error: null }));
    searchCards({ ...req, page: nextPage }, ctrl.signal).then(
      (res) => {
        if (id !== runId.current) return;
        page.current = nextPage;
        setState((s) => {
          const seen = new Set(s.cards.map((c) => c.id));
          return { ...s, cards: [...s.cards, ...res.cards.filter((c) => !seen.has(c.id))], hasMore: res.hasMore, loadingMore: false };
        });
      },
      (e: unknown) => {
        if (isAbortError(e) || id !== runId.current) return;
        setState((s) => ({ ...s, loadingMore: false, error: describeError(e) }));
      },
    );
  }, []);

  const retry = useCallback(() => {
    if (request.current) search(request.current);
  }, [search]);

  const reset = useCallback(() => {
    controller.current?.abort();
    runId.current++;
    request.current = null;
    setState(INITIAL);
  }, []);

  return { state, search, loadMore, retry, reset };
}
