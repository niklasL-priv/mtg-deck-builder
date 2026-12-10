import { useMemo, useState } from 'react';
import { useDecks } from '../hooks/useDecks';
import { countCards } from '../lib/deckStats';
import { FORMAT_ORDER, FORMAT_RULES } from '../lib/formatRules';
import type { Deck } from '../types/deck';
import { ContextMenu, useMenuState, type MenuItem } from './ContextMenu';
import { Icon } from './Icon';
import { useToast } from './Toast';

const size = (d: Deck) => countCards(d.main) + countCards(d.side) + countCards(d.commander);

function DeckItem({ deck, active, onPick, onRemove }: { deck: Deck; active: boolean; onPick: () => void; onRemove: (d: Deck) => void }) {
  const { renameDeck, duplicateDeck } = useDecks();
  const menu = useMenuState();
  const [editing, setEditing] = useState<string | null>(null);
  const items: MenuItem[] = [
    { label: 'Umbenennen', icon: 'pencil', onSelect: () => setEditing(deck.name) },
    { label: 'Duplizieren', icon: 'copy', onSelect: () => duplicateDeck(deck.id) },
    'sep',
    { label: 'Löschen', icon: 'trash', danger: true, onSelect: () => onRemove(deck) },
  ];
  const commit = () => { if (editing !== null) renameDeck(deck.id, editing); setEditing(null); };

  return (
    <li>
      {editing !== null ? (
        <input className="sidebar__rename" autoFocus aria-label="Deckname" value={editing} onChange={(e) => setEditing(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(null); }} />
      ) : (
        <button type="button" className={`sidebar__item ${active ? 'is-active' : ''}`} aria-current={active ? 'true' : undefined} onClick={onPick} {...menu.triggers}>
          <span className="sidebar__name">{deck.name}</span>
          <span className="sidebar__count num">{size(deck)}</span>
        </button>
      )}
      {menu.at && <ContextMenu at={menu.at} items={items} onClose={menu.close} label={`Aktionen für ${deck.name}`} />}
    </li>
  );
}

interface Props {
  onNavigate?: () => void;
  onCollection: () => void;
  onSettings: () => void;
  fullscreen?: boolean;
}

/** Seitenleiste: Decks (nach Format gruppiert, durchsuchbar), darunter Sammlung und Einstellungen. */
export function Sidebar({ onNavigate, onCollection, onSettings, fullscreen = false }: Props) {
  const { decks, activeDeck, selectDeck, createDeck, deleteDeck, restoreDecks } = useDecks();
  const toast = useToast();
  const [q, setQ] = useState('');

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = decks.filter((d) => !needle || d.name.toLowerCase().includes(needle));
    return FORMAT_ORDER.map((f) => ({ id: f, label: FORMAT_RULES[f].label, decks: list.filter((d) => d.format === f) })).filter((g) => g.decks.length > 0);
  }, [decks, q]);

  const remove = (deck: Deck) => {
    const snapshot = decks;
    deleteDeck(deck.id);
    toast.show(`„${deck.name}“ gelöscht`, { action: { label: 'Rückgängig', run: () => restoreDecks(snapshot) } });
  };

  return (
    <nav className={`sidebar ${fullscreen ? 'sidebar--full' : ''}`} aria-label="Decks">
      <div className="sidebar__top">
        <button type="button" className="btn btn--block" onClick={() => { createDeck(); onNavigate?.(); }}><Icon name="plus" /> Neues Deck</button>
        <div className="searchfield searchfield--sm">
          <Icon name="search" />
          <input type="search" placeholder="Decks durchsuchen" aria-label="Decks durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="sidebar__scroll">
        {groups.length === 0 && <p className="muted small sidebar__none">Kein Deck gefunden.</p>}
        {groups.map((g) => (
          <section key={g.id} aria-label={g.label}>
            <h3 className="sidebar__group">{g.label}</h3>
            <ul className="sidebar__list">
              {g.decks.map((d) => (
                <DeckItem key={d.id} deck={d} active={d.id === activeDeck.id} onRemove={remove} onPick={() => { selectDeck(d.id); onNavigate?.(); }} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="sidebar__bottom">
        <button type="button" className="sidebar__item" onClick={onCollection}><Icon name="library" /> <span className="sidebar__name">Sammlung</span></button>
        <button type="button" className="sidebar__item" onClick={onSettings}><Icon name="sliders" /> <span className="sidebar__name">Einstellungen</span></button>
      </div>
    </nav>
  );
}
