import type { Deck, DeckEntry, FormatId, Finish } from '../types/deck';
import { FORMAT_RULES } from './formatRules';

/** Aktuelle Version des gespeicherten Deck-Schemas. */
export const SCHEMA_VERSION = 2;

export interface StoredDecks {
  version: number;
  decks: unknown[];
  activeId?: string;
}

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** v1 (Prototyp): `foil: boolean`, keine Zonen `maybe`, kein Format, keine Tags. */
function v1ToV2(stored: StoredDecks): StoredDecks {
  const entry = (e: unknown): unknown => {
    if (!isRecord(e)) return e;
    const { foil, ...rest } = e;
    return { ...rest, finish: foil === true ? 'foil' : 'nonfoil', tags: [] };
  };
  const decks = stored.decks.map((d) => {
    if (!isRecord(d)) return d;
    const list = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]).map(entry) : []);
    return { ...d, format: 'freeform', main: list('main'), side: list('side'), commander: list('commander'), maybe: [] };
  });
  return { ...stored, version: 2, decks };
}

const MIGRATIONS: Record<number, (s: StoredDecks) => StoredDecks> = { 1: v1ToV2 };

/** Führt alle nötigen Migrationen nacheinander aus. */
export function migrate(raw: unknown): StoredDecks | null {
  if (!isRecord(raw) || !Array.isArray(raw.decks)) return null;
  let stored: StoredDecks = {
    version: typeof raw.version === 'number' ? raw.version : 1,
    decks: raw.decks,
    activeId: typeof raw.activeId === 'string' ? raw.activeId : undefined,
  };
  if (stored.version > SCHEMA_VERSION) return null; // aus einer neueren App-Version
  while (stored.version < SCHEMA_VERSION) {
    const step = MIGRATIONS[stored.version];
    if (!step) return null;
    stored = step(stored);
  }
  return stored;
}

const FINISHES: Finish[] = ['nonfoil', 'foil', 'etched'];

function sanitizeEntries(v: unknown): DeckEntry[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((e: unknown) => {
    if (!isRecord(e) || !isRecord(e.card) || typeof e.card.id !== 'string') return [];
    if (typeof e.qty !== 'number' || e.qty <= 0) return [];
    return [{
      card: e.card as unknown as DeckEntry['card'],
      qty: e.qty,
      finish: FINISHES.includes(e.finish as Finish) ? (e.finish as Finish) : 'nonfoil',
      tags: Array.isArray(e.tags) ? e.tags.filter((t): t is string => typeof t === 'string') : [],
      fetchedAt: typeof e.fetchedAt === 'number' ? e.fetchedAt : 0,
    }];
  });
}

/** Validiert migrierte Daten und liefert typsichere Decks. */
export function toDecks(stored: StoredDecks): Deck[] {
  return stored.decks.flatMap((d: unknown) => {
    if (!isRecord(d) || typeof d.id !== 'string') return [];
    const format = typeof d.format === 'string' && d.format in FORMAT_RULES ? (d.format as FormatId) : 'freeform';
    return [{
      id: d.id,
      name: typeof d.name === 'string' ? d.name : 'Deck',
      format,
      main: sanitizeEntries(d.main),
      side: sanitizeEntries(d.side),
      commander: sanitizeEntries(d.commander),
      maybe: sanitizeEntries(d.maybe),
      createdAt: typeof d.createdAt === 'number' ? d.createdAt : Date.now(),
      updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : Date.now(),
    }];
  });
}
