import { useState } from 'react';
import type { useSearchStore } from '../hooks/useSearchStore';
import { buildQuery, type DeckContext, type Filters, type SearchOptions } from '../lib/queryBuilder';
import { FORMAT_RULES } from '../lib/formatRules';
import { searchLabel } from '../lib/searchHistory';
import type { FormatId } from '../types/deck';

interface Props {
  filters: Filters;
  ctx: DeckContext;
  format: FormatId;
  options: SearchOptions;
  onOptions: (o: SearchOptions) => void;
  store: ReturnType<typeof useSearchStore>;
  onRun: (f: Filters) => void;
}

/** Automatische Zusatzfilter, Sprache sowie Verlauf und gespeicherte Suchen. */
export function SearchExtras({ filters, ctx, format, options, onOptions, store, onRun }: Props) {
  const [name, setName] = useState('');
  const formatLabel = FORMAT_RULES[format].label;
  const canFormat = ctx.legalityKey !== undefined;
  const canIdentity = ctx.commanderIdentity !== undefined && ctx.commanderIdentity !== null;

  return (
    <div className="searchextras">
      <div className="searchextras__opts">
        <label className="inline" title={canFormat ? undefined : 'Wähle für das Deck ein Format (nicht Freiform)'}>
          <input type="checkbox" checked={options.restrictFormat && canFormat} disabled={!canFormat}
            onChange={(e) => onOptions({ ...options, restrictFormat: e.target.checked })} /> Nur legal in {canFormat ? formatLabel : 'Deck-Format'}
        </label>
        <label className="inline" title={canIdentity ? undefined : 'Gilt, sobald im Commander-Deck ein Commander gewählt ist'}>
          <input type="checkbox" checked={options.restrictIdentity && canIdentity} disabled={!canIdentity}
            onChange={(e) => onOptions({ ...options, restrictIdentity: e.target.checked })} /> Nur Commander-Farbidentität
        </label>
        <label className="inline">Sprache
          <select value={options.lang} onChange={(e) => onOptions({ ...options, lang: e.target.value as 'en' | 'de' })}>
            <option value="en">Englisch</option>
            <option value="de">Deutsch (lang:de)</option>
          </select>
        </label>
      </div>
      {options.lang === 'de' && <p className="muted small">Deutsch: nur Karten mit deutschem Druck; die Namensvorschläge bleiben englisch.</p>}

      <details className="searchextras__history">
        <summary>Verlauf &amp; gespeicherte Suchen</summary>
        <form className="inline" onSubmit={(e) => { e.preventDefault(); if (buildQuery(filters)) { store.save(name || buildQuery(filters), filters); setName(''); } }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name für aktuelle Suche" aria-label="Name der gespeicherten Suche" />
          <button type="submit" disabled={!buildQuery(filters)}>Suche speichern</button>
        </form>
        <h5>Gespeichert</h5>
        {store.saved.length === 0 ? <p className="muted small">Noch keine gespeicherten Suchen.</p> : (
          <ul className="history">{store.saved.map((s) => (
            <li key={s.id}>
              <button type="button" className="link" onClick={() => onRun(s.filters)}>{s.name}</button>
              <span className="muted small"> {searchLabel(s.filters)}</span>
              <button type="button" className="danger" aria-label={`${s.name} löschen`} onClick={() => store.remove(s.id)}>✕</button>
            </li>
          ))}</ul>
        )}
        <h5>Zuletzt gesucht {store.history.length > 0 && <button type="button" className="link" onClick={store.clearHistory}>leeren</button>}</h5>
        {store.history.length === 0 ? <p className="muted small">Noch keine Suchen.</p> : (
          <ul className="history">{store.history.map((f, i) => (
            <li key={i}><button type="button" className="link" onClick={() => onRun(f)}>{searchLabel(f)}</button></li>
          ))}</ul>
        )}
      </details>
    </div>
  );
}
