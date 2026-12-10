import { useEffect, useState } from 'react';
import { getCollection, isAbortError } from '../api/scryfall';
import type { Card } from '../types/scryfall';

/** Reichert die (reinen Namens-)Vorschläge mit Bild, Typ und Preis an – ein einziger gecachter Sammelabruf. */
export function useSuggestionCards(names: string[]): Map<string, Card> {
  const [cards, setCards] = useState<Map<string, Card>>(new Map());
  const key = names.slice(0, 6).join('\n');
  useEffect(() => {
    if (!key) { setCards((m) => (m.size === 0 ? m : new Map())); return; }
    const ctrl = new AbortController();
    getCollection(key.split('\n').map((name) => ({ name })), { signal: ctrl.signal }).then(
      (r) => setCards(new Map(r.cards.map((c) => [c.name.toLowerCase(), c]))),
      (e: unknown) => { if (!isAbortError(e)) setCards(new Map()); },
    );
    return () => ctrl.abort();
  }, [key]);
  return cards;
}
