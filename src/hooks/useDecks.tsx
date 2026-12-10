import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import type { Deck, DeckEntry, FormatId, Finish, Zone } from '../types/deck';
import { ZONE_LIST } from '../types/deck';
import type { Card } from '../types/scryfall';
import { availableFinishes } from '../lib/cardUtils';
import { SCHEMA_VERSION, migrate, toDecks } from '../lib/migrate';
import { mapZones, refreshCards } from '../lib/deckOps';
import { storageGet, storageSet } from '../lib/storage';

const STORAGE_KEY = 'mtg.decks';
const LEGACY_KEY = 'mtg.decks.v1'; // Prototyp-Schema, wird gelesen und migriert, nie überschrieben
export const HISTORY_LIMIT = 100;

export type ZoneEntries = Record<Zone, DeckEntry[]>;

interface History {
  past: Deck[];
  future: Deck[];
}

export interface State {
  decks: Deck[];
  activeId: string;
  /** Undo/Redo je Deck (nur Sitzung, wird nicht gespeichert) */
  history: Record<string, History>;
}

export interface Replacement {
  zone: Zone;
  oldId: string;
  card: Card;
}

export type Action =
  | { type: 'create'; id: string; name: string; entries?: ZoneEntries; format?: FormatId }
  | { type: 'rename'; id: string; name: string }
  | { type: 'delete'; id: string; fallbackId: string }
  | { type: 'duplicate'; id: string; newId: string }
  | { type: 'select'; id: string }
  | { type: 'setFormat'; format: FormatId }
  | { type: 'add'; zone: Zone; card: Card; qty: number; at: number }
  | { type: 'addMany'; deckId: string; entries: ZoneEntries }
  | { type: 'setQty'; zone: Zone; cardId: string; qty: number }
  | { type: 'remove'; zone: Zone; cardId: string }
  | { type: 'setFinish'; zone: Zone; cardId: string; finish: Finish }
  | { type: 'setTags'; zone: Zone; cardId: string; tags: string[] }
  | { type: 'move'; from: Zone; to: Zone; cardId: string }
  | { type: 'replace'; items: Replacement[]; at: number }
  | { type: 'updateCards'; cards: Card[]; at: number }
  | { type: 'restore'; decks: Deck[] }
  | { type: 'undo' }
  | { type: 'redo' };

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function emptyZones(): ZoneEntries {
  return { main: [], side: [], commander: [], maybe: [] };
}

function makeDeck(name: string, entries: ZoneEntries = emptyZones(), id = newId(), format: FormatId = 'freeform'): Deck {
  const now = Date.now();
  return { id, name, format, ...entries, createdAt: now, updatedAt: now };
}

function mergeInto(list: DeckEntry[], incoming: DeckEntry[], zone: Zone): DeckEntry[] {
  const out = list.map((e) => ({ ...e }));
  for (const inc of incoming) {
    const existing = out.find((e) => e.card.id === inc.card.id);
    if (existing) existing.qty = zone === 'commander' ? 1 : existing.qty + inc.qty;
    else out.push({ ...inc, qty: zone === 'commander' ? 1 : inc.qty });
  }
  return out;
}

function touch(deck: Deck, patch: Partial<Deck>): Deck {
  return { ...deck, ...patch, updatedAt: Date.now() };
}

/** Finish beibehalten, wenn der neue Druck ihn anbietet, sonst den ersten verfügbaren. */
function fitFinish(finish: Finish, card: Card): Finish {
  const avail = availableFinishes(card);
  return avail.includes(finish) ? finish : (avail[0] ?? 'nonfoil');
}

function replaceInList(l: DeckEntry[], r: Replacement, at: number): DeckEntry[] {
  const old = l.find((e) => e.card.id === r.oldId);
  if (!old) return l;
  const target = l.find((e) => e.card.id === r.card.id);
  if (target && target !== old) {
    return l
      .filter((e) => e !== old)
      .map((e) => (e === target ? { ...e, qty: e.qty + old.qty, card: r.card, fetchedAt: at } : e));
  }
  return l.map((e) => (e === old ? { ...e, card: r.card, finish: fitFinish(e.finish, r.card), fetchedAt: at } : e));
}

function coreReducer(state: State, a: Action): State {
  const updateActive = (fn: (d: Deck) => Deck): State => ({
    ...state,
    decks: state.decks.map((d) => (d.id === state.activeId ? fn(d) : d)),
  });
  const updateZone = (zone: Zone, fn: (l: DeckEntry[]) => DeckEntry[]): State =>
    updateActive((d) => touch(d, { [zone]: fn(d[zone]) }));

  switch (a.type) {
    case 'create': {
      const deck = makeDeck(a.name, a.entries, a.id, a.format);
      return { ...state, decks: [...state.decks, deck], activeId: deck.id };
    }
    case 'rename':
      return { ...state, decks: state.decks.map((d) => (d.id === a.id ? touch(d, { name: a.name }) : d)) };
    case 'delete': {
      const rest = state.decks.filter((d) => d.id !== a.id);
      const { [a.id]: _removed, ...history } = state.history;
      void _removed;
      if (rest.length === 0) {
        const fresh = makeDeck('Neues Deck', emptyZones(), a.fallbackId);
        return { decks: [fresh], activeId: fresh.id, history };
      }
      return { decks: rest, activeId: state.activeId === a.id ? (rest[0]?.id ?? state.activeId) : state.activeId, history };
    }
    case 'duplicate': {
      const src = state.decks.find((d) => d.id === a.id);
      if (!src) return state;
      const copy = makeDeck(`${src.name} (Kopie)`, mapZones(src, (l) => l.map((e) => ({ ...e }))), a.newId, src.format);
      return { ...state, decks: [...state.decks, copy], activeId: copy.id };
    }
    case 'select':
      return state.decks.some((d) => d.id === a.id) ? { ...state, activeId: a.id } : state;
    case 'setFormat':
      return updateActive((d) => touch(d, { format: a.format }));
    case 'add':
      return updateZone(a.zone, (l) =>
        mergeInto(l, [{ card: a.card, qty: a.qty, finish: fitFinish('nonfoil', a.card), tags: [], fetchedAt: a.at }], a.zone),
      );
    case 'addMany':
      return {
        ...state,
        decks: state.decks.map((d) =>
          d.id === a.deckId ? touch(d, mapZones(d, (l, z) => mergeInto(l, a.entries[z], z))) : d,
        ),
      };
    case 'setQty':
      return updateZone(a.zone, (l) =>
        a.qty <= 0
          ? l.filter((e) => e.card.id !== a.cardId)
          : l.map((e) => (e.card.id === a.cardId ? { ...e, qty: a.zone === 'commander' ? Math.min(a.qty, 2) : a.qty } : e)),
      );
    case 'remove':
      return updateZone(a.zone, (l) => l.filter((e) => e.card.id !== a.cardId));
    case 'setFinish':
      return updateZone(a.zone, (l) => l.map((e) => (e.card.id === a.cardId ? { ...e, finish: a.finish } : e)));
    case 'setTags':
      return updateZone(a.zone, (l) => l.map((e) => (e.card.id === a.cardId ? { ...e, tags: a.tags } : e)));
    case 'move': {
      if (a.from === a.to) return state;
      return updateActive((d) => {
        const entry = d[a.from].find((e) => e.card.id === a.cardId);
        if (!entry) return d;
        return touch(d, {
          [a.from]: d[a.from].filter((e) => e.card.id !== a.cardId),
          [a.to]: mergeInto(d[a.to], [entry], a.to),
        });
      });
    }
    case 'replace':
      return updateActive((d) =>
        touch(d, mapZones(d, (l, z) => a.items.filter((r) => r.zone === z).reduce((acc, r) => replaceInList(acc, r, a.at), l))),
      );
    case 'updateCards': {
      const byId = new Map(a.cards.map((c) => [c.id, c]));
      return updateActive((d) => touch(d, refreshCards(d, byId, a.at)));
    }
    case 'restore': {
      if (a.decks.length === 0) return state;
      const active = a.decks.some((d) => d.id === state.activeId) ? state.activeId : (a.decks[0] as Deck).id;
      return { decks: a.decks, activeId: active, history: {} };
    }
    case 'undo':
    case 'redo':
      return state;
  }
}

/** Aktionen, die als Undo-Schritt zählen (Datenaktualisierung und Navigation nicht). */
const UNDOABLE = new Set<Action['type']>([
  'add', 'addMany', 'setQty', 'remove', 'setFinish', 'setTags', 'move', 'replace', 'setFormat', 'rename',
]);

export function deckReducer(state: State, a: Action): State {
  if (a.type === 'undo' || a.type === 'redo') {
    const h = state.history[state.activeId];
    const current = state.decks.find((d) => d.id === state.activeId);
    if (!h || !current) return state;
    let restored: Deck | undefined;
    let next: History;
    if (a.type === 'undo') {
      restored = h.past[h.past.length - 1];
      next = { past: h.past.slice(0, -1), future: [current, ...h.future] };
    } else {
      restored = h.future[0];
      next = { past: [...h.past, current].slice(-HISTORY_LIMIT), future: h.future.slice(1) };
    }
    if (!restored) return state;
    const target = restored;
    return {
      ...state,
      decks: state.decks.map((d) => (d.id === state.activeId ? target : d)),
      history: { ...state.history, [state.activeId]: next },
    };
  }

  const next = coreReducer(state, a);

  if (a.type === 'updateCards') {
    // Frische Kartendaten auch in die History übernehmen, damit Undo keine alten Preise zurückbringt.
    const byId = new Map(a.cards.map((c) => [c.id, c]));
    const h = state.history[state.activeId];
    if (!h) return next;
    return {
      ...next,
      history: {
        ...next.history,
        [state.activeId]: {
          past: h.past.map((d) => refreshCards(d, byId, null)),
          future: h.future.map((d) => refreshCards(d, byId, null)),
        },
      },
    };
  }

  if (!UNDOABLE.has(a.type)) return next;
  const deckId = a.type === 'addMany' ? a.deckId : a.type === 'rename' ? a.id : state.activeId;
  const before = state.decks.find((d) => d.id === deckId);
  const after = next.decks.find((d) => d.id === deckId);
  if (!before || !after || before === after) return next;
  const h = state.history[deckId] ?? { past: [], future: [] };
  return { ...next, history: { ...next.history, [deckId]: { past: [...h.past, before].slice(-HISTORY_LIMIT), future: [] } } };
}

/* ------------------------------------------------------------ Persistenz */

function load(): State {
  for (const key of [STORAGE_KEY, LEGACY_KEY]) {
    try {
      const raw = storageGet(key);
      if (!raw) continue;
      const stored = migrate(JSON.parse(raw));
      if (!stored) continue;
      const decks = toDecks(stored);
      const first = decks[0];
      if (first) {
        const active = stored.activeId !== undefined && decks.some((d) => d.id === stored.activeId);
        return { decks, activeId: active ? (stored.activeId as string) : first.id, history: {} };
      }
    } catch {
      /* defekte Daten: nächsten Schlüssel versuchen */
    }
  }
  const deck = makeDeck('Neues Deck');
  return { decks: [deck], activeId: deck.id, history: {} };
}

/* --------------------------------------------------------------- Context */

export interface DecksState {
  decks: Deck[];
  activeDeck: Deck;
  /** Gesetzt, wenn localStorage nicht beschrieben werden konnte. */
  saveError: string | null;
  canUndo: boolean;
  canRedo: boolean;
}

export interface DecksActions {
  undo: () => void;
  redo: () => void;
  createDeck: (name?: string, entries?: ZoneEntries, format?: FormatId) => string;
  renameDeck: (id: string, name: string) => void;
  deleteDeck: (id: string) => void;
  duplicateDeck: (id: string) => void;
  selectDeck: (id: string) => void;
  setFormat: (format: FormatId) => void;
  addCard: (zone: Zone, card: Card, qty?: number) => void;
  addMany: (deckId: string, entries: ZoneEntries) => void;
  setQty: (zone: Zone, cardId: string, qty: number) => void;
  removeCard: (zone: Zone, cardId: string) => void;
  setFinish: (zone: Zone, cardId: string, finish: Finish) => void;
  setTags: (zone: Zone, cardId: string, tags: string[]) => void;
  moveCard: (from: Zone, to: Zone, cardId: string) => void;
  replaceCard: (zone: Zone, oldId: string, card: Card) => void;
  /** Mehrere Ersetzungen als ein einziger Undo-Schritt. */
  replaceMany: (items: Replacement[]) => void;
  updateCards: (cards: Card[]) => void;
  /** Ersetzt alle Decks (Backup-Wiederherstellung); die Undo-Historie wird verworfen. */
  restoreDecks: (decks: Deck[]) => void;
}

export type DecksApi = DecksState & DecksActions;

const DecksContext = createContext<DecksApi | null>(null);
const ActionsContext = createContext<DecksActions | null>(null);

export function DecksProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(deckReducer, undefined, load);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const ok = storageSet(
      STORAGE_KEY,
      JSON.stringify({ version: SCHEMA_VERSION, decks: state.decks, activeId: state.activeId }),
    );
    setSaveError(ok ? null : 'Decks konnten nicht in localStorage gespeichert werden (Speicher voll oder gesperrt). Exportiere dein Deck als Text.');
  }, [state.decks, state.activeId]);

  const actions = useMemo<DecksActions>(() => ({
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    createDeck: (name = 'Neues Deck', entries, format) => {
      const id = newId();
      dispatch({ type: 'create', id, name, entries, format });
      return id;
    },
    renameDeck: (id, name) => dispatch({ type: 'rename', id, name: name.trim() || 'Unbenannt' }),
    deleteDeck: (id) => dispatch({ type: 'delete', id, fallbackId: newId() }),
    duplicateDeck: (id) => dispatch({ type: 'duplicate', id, newId: newId() }),
    selectDeck: (id) => dispatch({ type: 'select', id }),
    setFormat: (format) => dispatch({ type: 'setFormat', format }),
    addCard: (zone, card, qty = 1) => dispatch({ type: 'add', zone, card, qty, at: Date.now() }),
    addMany: (deckId, entries) => dispatch({ type: 'addMany', deckId, entries }),
    setQty: (zone, cardId, qty) => dispatch({ type: 'setQty', zone, cardId, qty }),
    removeCard: (zone, cardId) => dispatch({ type: 'remove', zone, cardId }),
    setFinish: (zone, cardId, finish) => dispatch({ type: 'setFinish', zone, cardId, finish }),
    setTags: (zone, cardId, tags) => dispatch({ type: 'setTags', zone, cardId, tags }),
    moveCard: (from, to, cardId) => dispatch({ type: 'move', from, to, cardId }),
    replaceCard: (zone, oldId, card) => dispatch({ type: 'replace', items: [{ zone, oldId, card }], at: Date.now() }),
    replaceMany: (items) => items.length > 0 && dispatch({ type: 'replace', items, at: Date.now() }),
    updateCards: (cards) => dispatch({ type: 'updateCards', cards, at: Date.now() }),
    restoreDecks: (decks) => dispatch({ type: 'restore', decks }),
  }), []);

  const api = useMemo<DecksApi>(() => {
    const activeDeck = state.decks.find((d) => d.id === state.activeId) ?? (state.decks[0] as Deck);
    const h = state.history[activeDeck.id];
    return {
      ...actions,
      decks: state.decks,
      activeDeck,
      saveError,
      canUndo: (h?.past.length ?? 0) > 0,
      canRedo: (h?.future.length ?? 0) > 0,
    };
  }, [state, saveError, actions]);

  return <ActionsContext.Provider value={actions}><DecksContext.Provider value={api}>{children}</DecksContext.Provider></ActionsContext.Provider>;
}

export function useDecks(): DecksApi {
  const ctx = useContext(DecksContext);
  if (!ctx) throw new Error('useDecks muss innerhalb von <DecksProvider> verwendet werden');
  return ctx;
}

/** Nur die (stabilen) Aktionen – löst bei Deck-Änderungen kein Re-Render aus. */
export function useDeckActions(): DecksActions {
  const ctx = useContext(ActionsContext);
  if (!ctx) throw new Error('useDeckActions muss innerhalb von <DecksProvider> verwendet werden');
  return ctx;
}

export { ZONE_LIST };
