import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { appendSnapshot, type Snapshot } from '../lib/priceHistory';
import { storageGet, storageSet } from '../lib/storage';

const KEY = 'mtg.pricehistory';
export const PRICE_HISTORY_VERSION = 1;

interface Api {
  get: (deckId: string) => Snapshot[];
  record: (deckId: string, snap: Snapshot) => void;
  clear: (deckId: string) => void;
}

const Ctx = createContext<Api | null>(null);

function load(): Record<string, Snapshot[]> {
  try {
    const parsed: unknown = JSON.parse(storageGet(KEY) ?? 'null');
    if (typeof parsed === 'object' && parsed !== null && (parsed as { version?: number }).version === PRICE_HISTORY_VERSION) {
      const by = (parsed as { byDeck?: Record<string, Snapshot[]> }).byDeck;
      if (by && typeof by === 'object') return by;
    }
  } catch { /* defekt: leer starten */ }
  return {};
}

export function PriceHistoryProvider({ children }: { children: ReactNode }) {
  const [byDeck, setByDeck] = useState<Record<string, Snapshot[]>>(load);
  useEffect(() => { storageSet(KEY, JSON.stringify({ version: PRICE_HISTORY_VERSION, byDeck })); }, [byDeck]);

  const api = useMemo<Api>(() => ({
    get: (id) => byDeck[id] ?? [],
    record: (id, snap) => setByDeck((m) => ({ ...m, [id]: appendSnapshot(m[id] ?? [], snap) })),
    clear: (id) => setByDeck((m) => { const { [id]: _drop, ...rest } = m; void _drop; return rest; }),
  }), [byDeck]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function usePriceHistory(): Api {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePriceHistory benötigt <PriceHistoryProvider>');
  return ctx;
}
