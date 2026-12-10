import { useCallback, useState } from 'react';
import { storageGet, storageSet } from '../lib/storage';

/** useState mit localStorage-Persistenz für kleine UI-Einstellungen (z. B. Ansicht). */
export function usePersistentState<T extends string>(key: string, initial: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const raw = storageGet(key);
    return raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : initial;
  });
  const set = useCallback((v: T) => {
    setValue(v);
    storageSet(key, v);
  }, [key]);
  return [value, set];
}
