import { useState } from 'react';
import { useDecks } from '../hooks/useDecks';

/** Deckname, per Klick inline editierbar (Enter = übernehmen, Esc = verwerfen). */
export function DeckName({ className = '' }: { className?: string }) {
  const { activeDeck, renameDeck } = useDecks();
  const [editing, setEditing] = useState<string | null>(null);
  const commit = () => { if (editing !== null && editing.trim()) renameDeck(activeDeck.id, editing); setEditing(null); };
  return editing === null ? (
    <button type="button" className={`deckname ${className}`} title="Umbenennen" onClick={() => setEditing(activeDeck.name)}>{activeDeck.name}</button>
  ) : (
    <input className={`deckname deckname--edit ${className}`} autoFocus aria-label="Deckname" value={editing} onChange={(e) => setEditing(e.target.value)} onBlur={commit}
      onFocus={(e) => e.currentTarget.select()} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(null); }} />
  );
}
