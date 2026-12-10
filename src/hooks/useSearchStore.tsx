import { useCallback, useEffect, useState } from 'react';
import { emptyFilters, type Filters } from '../lib/queryBuilder';
import { pushHistory, type SavedSearch } from '../lib/searchHistory';
import { storageGet, storageSet } from '../lib/storage';

const KEY = 'mtg.searches';
const VERSION = 1;

interface Stored {
  history: Filters[];
  saved: SavedSearch[];
}

function load(): Stored {
  try {
    const p: unknown = JSON.parse(storageGet(KEY) ?? 'null');
    if (typeof p === 'object' && p !== null && (p as { version?: number }).version === VERSION) {
      const { history, saved } = p as { history?: Filters[]; saved?: SavedSearch[] };
      // fehlende Felder (ältere Filter-Versionen) mit Standardwerten auffüllen
      const fix = (f: Filters): Filters => ({ ...emptyFilters, ...f });
      return {
        history: Array.isArray(history) ? history.map(fix) : [],
        saved: Array.isArray(saved) ? saved.filter((s) => typeof s?.name === 'string').map((s) => ({ ...s, filters: fix(s.filters) })) : [],
      };
    }
  } catch { /* leer starten */ }
  return { history: [], saved: [] };
}

/** Suchverlauf und gespeicherte Suchen (localStorage). */
export function useSearchStore() {
  const [state, setState] = useState<Stored>(load);
  useEffect(() => { storageSet(KEY, JSON.stringify({ version: VERSION, ...state })); }, [state]);

  const record = useCallback((f: Filters) => setState((s) => ({ ...s, history: pushHistory(s.history, f) })), []);
  const save = useCallback((name: string, filters: Filters) => setState((s) => ({
    ...s, saved: [...s.saved, { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name.trim() || 'Suche', filters }],
  })), []);
  const remove = useCallback((id: string) => setState((s) => ({ ...s, saved: s.saved.filter((x) => x.id !== id) })), []);
  const clearHistory = useCallback(() => setState((s) => ({ ...s, history: [] })), []);
  return { ...state, record, save, remove, clearHistory };
}
