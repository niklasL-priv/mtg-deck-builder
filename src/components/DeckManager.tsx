import { useState } from 'react';
import { useDecks } from '../hooks/useDecks';

export function DeckManager() {
  const { decks, activeDeck, selectDeck, createDeck, renameDeck, duplicateDeck, deleteDeck } = useDecks();
  const [editing, setEditing] = useState<string | null>(null);

  const commit = () => {
    if (editing !== null) renameDeck(activeDeck.id, editing);
    setEditing(null);
  };

  return (
    <div className="deckmanager">
      {editing === null ? (
        <select aria-label="Deck wählen" value={activeDeck.id} onChange={(e) => selectDeck(e.target.value)}>
          {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      ) : (
        <input
          autoFocus
          aria-label="Deckname"
          value={editing}
          onChange={(e) => setEditing(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEditing(null);
          }}
        />
      )}
      <button type="button" onClick={() => createDeck()} title="Neues Deck">＋ Neu</button>
      <button type="button" onClick={() => setEditing(activeDeck.name)} title="Umbenennen">Umbenennen</button>
      <button type="button" onClick={() => duplicateDeck(activeDeck.id)} title="Duplizieren">Duplizieren</button>
      <button
        type="button"
        className="danger"
        title="Löschen"
        onClick={() => {
          if (window.confirm(`Deck „${activeDeck.name}“ wirklich löschen?`)) deleteDeck(activeDeck.id);
        }}
      >
        Löschen
      </button>
    </div>
  );
}
