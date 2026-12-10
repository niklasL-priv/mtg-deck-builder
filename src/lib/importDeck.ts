import { getCollection } from '../api/scryfall';
import type { DeckEntry, Zone } from '../types/deck';
import type { Card, CollectionIdentifier } from '../types/scryfall';
import { availableFinishes, frontName } from './cardUtils';
import { identifierFor, matchCard, type ParsedDeck, type ParsedLine } from './deckParser';

export interface ImportResult {
  entries: Record<Zone, DeckEntry[]>;
  /** Nicht gefundene Karten ("3 Name") */
  notFound: string[];
  /** Karten, bei denen der gewünschte Druck fehlte und ein Standarddruck genommen wurde */
  fallbackPrint: string[];
  unparsed: string[];
}

function unique(ids: CollectionIdentifier[]): CollectionIdentifier[] {
  const seen = new Set<string>();
  return ids.filter((i) => {
    const k = JSON.stringify(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Löst eine geparste Liste über `/cards/collection` auf (mit Fallbacks). */
export async function resolveImport(
  parsed: ParsedDeck,
  opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<ImportResult> {
  const matched = new Map<ParsedLine, Card>();
  const fallbackPrint: string[] = [];

  const first = await getCollection(unique(parsed.lines.map(identifierFor)), { signal: opts.signal, onProgress: opts.onProgress });
  let pool = first.cards;
  for (const line of parsed.lines) {
    const c = matchCard(line, pool);
    if (c) matched.set(line, c);
  }

  // Zweiter Durchgang: fehlender Druck -> Name; Doppelkarte -> Vorderseite.
  const retry = new Map<ParsedLine, CollectionIdentifier>();
  for (const line of parsed.lines) {
    if (matched.has(line)) continue;
    if (line.set && line.collectorNumber) retry.set(line, { name: line.name });
    else if (line.name.includes('//')) retry.set(line, { name: frontName(line.name) });
  }
  if (retry.size > 0) {
    const second = await getCollection(unique([...retry.values()]), { signal: opts.signal });
    pool = second.cards;
    for (const line of retry.keys()) {
      const c = matchCard({ ...line, set: undefined, collectorNumber: undefined }, pool);
      if (c) {
        matched.set(line, c);
        if (line.set) fallbackPrint.push(`${line.name} (${line.set.toUpperCase()}) ${line.collectorNumber ?? ''}`.trim());
      }
    }
  }

  const entries: Record<Zone, DeckEntry[]> = { main: [], side: [], commander: [], maybe: [] };
  const notFound: string[] = [];
  const now = Date.now();
  for (const line of parsed.lines) {
    const card = matched.get(line);
    if (!card) {
      notFound.push(`${line.qty} ${line.name}`);
      continue;
    }
    const list = entries[line.zone];
    const finish = availableFinishes(card).includes(line.finish) ? line.finish : (availableFinishes(card)[0] ?? 'nonfoil');
    const existing = list.find((e) => e.card.id === card.id);
    if (existing) existing.qty += line.qty;
    else list.push({ card, qty: line.qty, finish, tags: [...line.tags], fetchedAt: now });
  }
  return { entries, notFound, fallbackPrint, unparsed: parsed.unparsed };
}
