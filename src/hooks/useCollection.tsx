import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { itemKey, mergeItems, ownedMap, type CollectionItem } from '../lib/collection';
import { storageGet, storageSet } from '../lib/storage';

const KEY = 'mtg.collection';
export const COLLECTION_VERSION = 1;

interface CollectionApi {
  items: CollectionItem[];
  /** Besitz je Kartenname (siehe lib/collection.nameKey) */
  owned: Map<string, number>;
  total: number;
  saveError: boolean;
  add: (item: CollectionItem) => void;
  importItems: (items: CollectionItem[]) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  /** Ersetzt die gesamte Sammlung (Backup-Wiederherstellung). */
  replaceAll: (items: CollectionItem[]) => void;
  clear: () => void;
}

const Ctx = createContext<CollectionApi | null>(null);

export function sanitizeItems(raw: unknown): CollectionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((i: unknown) => {
    if (typeof i !== 'object' || i === null) return [];
    const r = i as Record<string, unknown>;
    if (typeof r.name !== 'string' || typeof r.qty !== 'number' || r.qty <= 0) return [];
    return [{
      name: r.name, qty: Math.floor(r.qty),
      set: typeof r.set === 'string' ? r.set : undefined,
      collectorNumber: typeof r.collectorNumber === 'string' ? r.collectorNumber : undefined,
    }];
  });
}

function load(): CollectionItem[] {
  try {
    const raw = storageGet(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && (parsed as { version?: number }).version === COLLECTION_VERSION) {
      return sanitizeItems((parsed as { items?: unknown }).items);
    }
  } catch { /* defekt: leere Sammlung */ }
  return [];
}

export function CollectionProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CollectionItem[]>(load);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    setSaveError(!storageSet(KEY, JSON.stringify({ version: COLLECTION_VERSION, items })));
  }, [items]);

  const api = useMemo<CollectionApi>(() => ({
    items,
    owned: ownedMap(items),
    total: items.reduce((n, i) => n + i.qty, 0),
    saveError,
    add: (item) => setItems((l) => mergeItems(l, [item])),
    importItems: (incoming) => setItems((l) => mergeItems(l, incoming)),
    setQty: (key, qty) => setItems((l) => (qty <= 0 ? l.filter((i) => itemKey(i) !== key) : l.map((i) => (itemKey(i) === key ? { ...i, qty } : i)))),
    remove: (key) => setItems((l) => l.filter((i) => itemKey(i) !== key)),
    replaceAll: (next) => setItems(next),
    clear: () => setItems([]),
  }), [items, saveError]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useCollection(): CollectionApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCollection benötigt <CollectionProvider>');
  return ctx;
}
