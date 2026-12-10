import { useEffect, useState } from 'react';
import { useDecks } from '../hooks/useDecks';

export function DeckManager() {
  const { decks, activeDeck, selectDeck, createDeck, renameDeck, duplicateDeck, deleteDeck, undo, redo, canUndo, canRedo } = useDecks();
  const [editing, setEditing] = useState<string | null>(null);

  // Strg/Cmd+Z = Undo, Strg+Y bzw. Strg+Shift+Z = Redo (nicht in Eingabefeldern, dort gilt das native Undo)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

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
      <button type="button" onClick={undo} disabled={!canUndo} title="Rückgängig (Strg+Z)" aria-label="Rückgängig">↶</button>
      <button type="button" onClick={redo} disabled={!canRedo} title="Wiederholen (Strg+Y)" aria-label="Wiederholen">↷</button>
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
