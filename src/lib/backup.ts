import type { Deck } from '../types/deck';
import { sanitizeItems, type CollectionItem } from './collection';
import { SCHEMA_VERSION, migrate, toDecks } from './migrate';

export const BACKUP_APP = 'mtg-deck-builder';

export function createBackup(decks: Deck[], collection: CollectionItem[], now: Date = new Date()): string {
  return JSON.stringify({ app: BACKUP_APP, schema: SCHEMA_VERSION, exportedAt: now.toISOString(), decks, collection }, null, 1);
}

export type ParsedBackup = { ok: true; decks: Deck[]; items: CollectionItem[]; exportedAt?: string } | { ok: false; error: string };

/** Liest ein Backup (auch älterer Schema-Versionen) und validiert es. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Die Datei ist kein gültiges JSON.' };
  }
  if (typeof raw !== 'object' || raw === null || (raw as { app?: unknown }).app !== BACKUP_APP) {
    return { ok: false, error: 'Das ist kein Backup dieser App.' };
  }
  const b = raw as { schema?: unknown; decks?: unknown; collection?: unknown; exportedAt?: unknown };
  if (typeof b.schema === 'number' && b.schema > SCHEMA_VERSION) {
    return { ok: false, error: 'Das Backup stammt aus einer neueren App-Version.' };
  }
  const stored = migrate({ version: typeof b.schema === 'number' ? b.schema : 1, decks: b.decks });
  if (!stored) return { ok: false, error: 'Die Deckdaten im Backup sind nicht lesbar.' };
  return {
    ok: true,
    decks: toDecks(stored),
    items: sanitizeItems(b.collection),
    exportedAt: typeof b.exportedAt === 'string' ? b.exportedAt : undefined,
  };
}

export type Resolution = 'overwrite' | 'copy' | 'skip';

export interface PlanItem {
  deck: Deck;
  existing?: Deck;
  status: 'new' | 'same' | 'conflict';
}

const sameContent = (a: Deck, b: Deck) =>
  a.name === b.name && a.format === b.format &&
  JSON.stringify([a.main, a.side, a.commander, a.maybe]) === JSON.stringify([b.main, b.side, b.commander, b.maybe]);

/** Vergleicht Backup-Decks mit den vorhandenen (Konflikt = gleiche ID, anderer Inhalt). */
export function planRestore(current: Deck[], incoming: Deck[]): PlanItem[] {
  return incoming.map((deck) => {
    const existing = current.find((d) => d.id === deck.id);
    if (!existing) return { deck, status: 'new' };
    return { deck, existing, status: sameContent(existing, deck) ? 'same' : 'conflict' };
  });
}

/** Wendet den Plan an; Konflikte ohne Auswahl werden als Kopie behalten (nichts geht verloren). */
export function applyRestore(current: Deck[], plan: PlanItem[], resolutions: Record<string, Resolution>, newId: () => string): Deck[] {
  let result = [...current];
  for (const item of plan) {
    if (item.status === 'same') continue;
    if (item.status === 'new') { result.push(item.deck); continue; }
    const r = resolutions[item.deck.id] ?? 'copy';
    if (r === 'overwrite') result = result.map((d) => (d.id === item.deck.id ? item.deck : d));
    else if (r === 'copy') result.push({ ...item.deck, id: newId(), name: `${item.deck.name} (Backup)` });
  }
  return result;
}
