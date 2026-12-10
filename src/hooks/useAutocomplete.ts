import { useEffect, useState } from 'react';
import { autocomplete, describeError, isAbortError } from '../api/scryfall';

export const AUTOCOMPLETE_DEBOUNCE_MS = 200;
export const AUTOCOMPLETE_MIN_CHARS = 2;

interface State {
  suggestions: string[];
  loading: boolean;
  error: string | null;
}

const IDLE: State = { suggestions: [], loading: false, error: null };

/** Autocomplete mit Debounce (200 ms), Mindestlänge 2 und Abbruch veralteter Requests. */
export function useAutocomplete(query: string, enabled: boolean): State {
  const [state, setState] = useState<State>(IDLE);

  useEffect(() => {
    const q = query.trim();
    if (!enabled || q.length < AUTOCOMPLETE_MIN_CHARS) {
      setState((s) => (s === IDLE ? s : IDLE));
      return;
    }
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    const timer = setTimeout(() => {
      autocomplete(q, controller.signal).then(
        (suggestions) => setState({ suggestions, loading: false, error: null }),
        (e: unknown) => {
          if (isAbortError(e)) return;
          setState({ suggestions: [], loading: false, error: describeError(e) });
        },
      );
    }, AUTOCOMPLETE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);

  return state;
}
