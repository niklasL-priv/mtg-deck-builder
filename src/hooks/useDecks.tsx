import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import type { Deck, DeckEntry, Zone } from '../types/deck';
import type { Card } from '../types/scryfall';
import { storageGet, storageSet } from '../lib/storage';

const STORAGE_KEY = 'mtg.decks.v1';
const ZONES: Zone[] = ['main', 'side', 'commander'];

export type ZoneEntries = Record<Zone, DeckEntry[]>;

interface State {
  decks: Deck[];
  activeId: string;
}

type Action =
  | { type: 'create'; id: string; name: string; entries?: ZoneEntries }
  | { type: 'rename'; id: string; name: string }
  | { type: 'delete'; id: string; fallbackId: string }
  | { type: 'duplicate'; id: string; newId: string }
  | { type: 'select'; id: string }
  | { type: 'add'; zone: Zone; card: Card; qty: number; at: number }
  | { type: 'addMany'; deckId: string; entries: ZoneEntries }
  | { type: 'setQty'; zone: Zone; cardId: string; qty: number }
  | { type: 'remove'; zone: Zone; cardId: string }
  | { type: 'toggleFoil'; zone: Zone; cardId: string }
  | { type: 'move'; from: Zone; to: Zone; cardId: string }
  | { type: 'replace'; zone: Zone; oldId: string; card: Card; at: number }
  | { type: 'updateCards'; cards: Card[]; at: number };

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function emptyZones(): ZoneEntries {
  return { main: [], side: [], commander: [] };
}

function makeDeck(name: string, entries: ZoneEntries = emptyZones(), id = newId()): Deck {
  const now = Date.now();
  return { id, name, ...entries, createdAt: now, updatedAt: now };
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

function reducer(state: State, a: Action): State {
  const updateActive = (fn: (d: Deck) => Deck): State => ({
    ...state,
    decks: state.decks.map((d) => (d.id === state.activeId ? fn(d) : d)),
  });
  const updateZone = (zone: Zone, fn: (l: DeckEntry[]) => DeckEntry[]): State =>
    updateActive((d) => touch(d, { [zone]: fn(d[zone]) }));

  switch (a.type) {
    case 'create': {
      const deck = makeDeck(a.name, a.entries, a.id);
      return { decks: [...state.decks, deck], activeId: deck.id };
    }
    case 'rename':
      return { ...state, decks: state.decks.map((d) => (d.id === a.id ? touch(d, { name: a.name }) : d)) };
    case 'delete': {
      const rest = state.decks.filter((d) => d.id !== a.id);
      if (rest.length === 0) {
        const fresh = makeDeck('Neues Deck', emptyZones(), a.fallbackId);
        return { decks: [fresh], activeId: fresh.id };
      }
      return { decks: rest, activeId: state.activeId === a.id ? (rest[0]?.id ?? state.activeId) : state.activeId };
    }
    case 'duplicate': {
      const src = state.decks.find((d) => d.id === a.id);
      if (!src) return state;
      const copy = makeDeck(`${src.name} (Kopie)`, {
        main: src.main.map((e) => ({ ...e })),
        side: src.side.map((e) => ({ ...e })),
        commander: src.commander.map((e) => ({ ...e })),
      }, a.newId);
      return { decks: [...state.decks, copy], activeId: copy.id };
    }
    case 'select':
      return state.decks.some((d) => d.id === a.id) ? { ...state, activeId: a.id } : state;
    case 'add':
      return updateZone(a.zone, (l) => mergeInto(l, [{ card: a.card, qty: a.qty, foil: false, fetchedAt: a.at }], a.zone));
    case 'addMany':
      return {
        ...state,
        decks: state.decks.map((d) =>
          d.id === a.deckId
            ? touch(d, {
                main: mergeInto(d.main, a.entries.main, 'main'),
                side: mergeInto(d.side, a.entries.side, 'side'),
                commander: mergeInto(d.commander, a.entries.commander, 'commander'),
              })
            : d,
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
    case 'toggleFoil':
      return updateZone(a.zone, (l) => l.map((e) => (e.card.id === a.cardId ? { ...e, foil: !e.foil } : e)));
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
      return updateZone(a.zone, (l) => {
        const old = l.find((e) => e.card.id === a.oldId);
        if (!old) return l;
        const target = l.find((e) => e.card.id === a.card.id);
        if (target && target !== old) {
          // Der neue Druck ist schon im Deck: Mengen zusammenführen.
          return l
            .filter((e) => e !== old)
            .map((e) => (e === target ? { ...e, qty: e.qty + old.qty, card: a.card, fetchedAt: a.at } : e));
        }
        return l.map((e) => (e === old ? { ...e, card: a.card, fetchedAt: a.at } : e));
      });
    case 'updateCards': {
      const byId = new Map(a.cards.map((c) => [c.id, c]));
      const refresh = (l: DeckEntry[]) =>
        l.map((e) => {
          const c = byId.get(e.card.id);
          return c ? { ...e, card: c, fetchedAt: a.at } : e;
        });
      return updateActive((d) => touch(d, { main: refresh(d.main), side: refresh(d.side), commander: refresh(d.commander) }));
    }
  }
}

/* ------------------------------------------------------------ Persistenz */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function sanitizeEntries(v: unknown): DeckEntry[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (e): e is DeckEntry =>
      isRecord(e) && isRecord(e.card) && typeof e.card.id === 'string' && typeof e.qty === 'number' && e.qty > 0,
  );
}

function load(): State {
  try {
    const raw = storageGet(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed) && Array.isArray(parsed.decks)) {
        const decks: Deck[] = parsed.decks.flatMap((d: unknown) => {
          if (!isRecord(d) || typeof d.id !== 'string') return [];
          return [{
            id: d.id,
            name: typeof d.name === 'string' ? d.name : 'Deck',
            main: sanitizeEntries(d.main),
            side: sanitizeEntries(d.side),
            commander: sanitizeEntries(d.commander),
            createdAt: typeof d.createdAt === 'number' ? d.createdAt : Date.now(),
            updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : Date.now(),
          }];
        });
        const first = decks[0];
        if (first) {
          const active = typeof parsed.activeId === 'string' && decks.some((d) => d.id === parsed.activeId);
          return { decks, activeId: active ? (parsed.activeId as string) : first.id };
        }
      }
    }
  } catch {
    /* defekte Daten: mit leerem Deck starten */
  }
  const deck = makeDeck('Neues Deck');
  return { decks: [deck], activeId: deck.id };
}

/* --------------------------------------------------------------- Context */

export interface DecksApi {
  decks: Deck[];
  activeDeck: Deck;
  /** Gesetzt, wenn localStorage nicht beschrieben werden konnte. */
  saveError: string | null;
  createDeck: (name?: string, entries?: ZoneEntries) => string;
  renameDeck: (id: string, name: string) => void;
  deleteDeck: (id: string) => void;
  duplicateDeck: (id: string) => void;
  selectDeck: (id: string) => void;
  addCard: (zone: Zone, card: Card, qty?: number) => void;
  addMany: (deckId: string, entries: ZoneEntries) => void;
  setQty: (zone: Zone, cardId: string, qty: number) => void;
  removeCard: (zone: Zone, cardId: string) => void;
  toggleFoil: (zone: Zone, cardId: string) => void;
  moveCard: (from: Zone, to: Zone, cardId: string) => void;
  replaceCard: (zone: Zone, oldId: string, card: Card) => void;
  updateCards: (cards: Card[]) => void;
}

const DecksContext = createContext<DecksApi | null>(null);

export function DecksProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const ok = storageSet(STORAGE_KEY, JSON.stringify({ version: 1, decks: state.decks, activeId: state.activeId }));
    setSaveError(ok ? null : 'Decks konnten nicht in localStorage gespeichert werden (Speicher voll oder gesperrt). Exportiere dein Deck als Text.');
  }, [state]);

  const api = useMemo<DecksApi>(() => {
    const activeDeck = state.decks.find((d) => d.id === state.activeId) ?? (state.decks[0] as Deck);
    return {
      decks: state.decks,
      activeDeck,
      saveError,
      createDeck: (name = 'Neues Deck', entries) => {
        const id = newId();
        dispatch({ type: 'create', id, name, entries });
        return id;
      },
      renameDeck: (id, name) => dispatch({ type: 'rename', id, name: name.trim() || 'Unbenannt' }),
      deleteDeck: (id) => dispatch({ type: 'delete', id, fallbackId: newId() }),
      duplicateDeck: (id) => dispatch({ type: 'duplicate', id, newId: newId() }),
      selectDeck: (id) => dispatch({ type: 'select', id }),
      addCard: (zone, card, qty = 1) => dispatch({ type: 'add', zone, card, qty, at: Date.now() }),
      addMany: (deckId, entries) => dispatch({ type: 'addMany', deckId, entries }),
      setQty: (zone, cardId, qty) => dispatch({ type: 'setQty', zone, cardId, qty }),
      removeCard: (zone, cardId) => dispatch({ type: 'remove', zone, cardId }),
      toggleFoil: (zone, cardId) => dispatch({ type: 'toggleFoil', zone, cardId }),
      moveCard: (from, to, cardId) => dispatch({ type: 'move', from, to, cardId }),
      replaceCard: (zone, oldId, card) => dispatch({ type: 'replace', zone, oldId, card, at: Date.now() }),
      updateCards: (cards) => dispatch({ type: 'updateCards', cards, at: Date.now() }),
    };
  }, [state, saveError]);

  return <DecksContext.Provider value={api}>{children}</DecksContext.Provider>;
}

export function useDecks(): DecksApi {
  const ctx = useContext(DecksContext);
  if (!ctx) throw new Error('useDecks muss innerhalb von <DecksProvider> verwendet werden');
  return ctx;
}

export { ZONES };
