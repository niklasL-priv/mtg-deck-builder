import { useState } from 'react';
import type { SortOrder } from '../types/scryfall';
import { Icon } from './Icon';
import { Popover } from './Popover';

export type CardSize = 'S' | 'M' | 'L';
export const CARD_SIZES: readonly CardSize[] = ['S', 'M', 'L'];

interface Props {
  summary: string;
  order: SortOrder;
  onOrder: (o: SortOrder) => void;
  size: CardSize;
  onSize: (s: CardSize) => void;
  canSave: boolean;
  onSave: (name: string) => void;
}

/** Ergebniszeile: Anzahl, Sortierung, Kartengröße (S/M/L), Suche speichern. */
export function ResultsBar({ summary, order, onOrder, size, onSize, canSave, onSave }: Props) {
  const [name, setName] = useState('');
  return (
    <div className="resultsbar">
      <p className="muted resultsbar__count" aria-live="polite">{summary}</p>
      <label className="inline resultsbar__sort"><span className="sr-only">Sortierung</span>
        <select value={order} onChange={(e) => onOrder(e.target.value as SortOrder)} aria-label="Sortierung">
          <option value="name">Name</option><option value="cmc">Manawert</option><option value="eur">Preis</option><option value="released">Neueste</option>
        </select>
      </label>
      <Popover label="Suche speichern" align="end" trigger={({ toggle, aria }) => (
        <button type="button" className="btn btn--icon" onClick={toggle} disabled={!canSave} aria-label="Suche speichern" title="Suche speichern" {...aria}><Icon name="bookmark" /></button>
      )}>
        {(close) => (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave(name); setName(''); close(); }}>
            <h3 className="pop__title">Suche speichern</h3>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" aria-label="Name der gespeicherten Suche" />
            <button type="submit" className="btn btn--primary">Speichern</button>
          </form>
        )}
      </Popover>
      <div className="seg resultsbar__size" role="group" aria-label="Kartengröße">
        {CARD_SIZES.map((s) => <button key={s} type="button" aria-pressed={size === s} aria-label={`Kartengröße ${s}`} onClick={() => onSize(s)}>{s}</button>)}
      </div>
    </div>
  );
}
