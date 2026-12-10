import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useAutocomplete } from '../hooks/useAutocomplete';
import { useSuggestionCards } from '../hooks/useSuggestionCards';
import { displayName, imageUrl, frontTypeLine } from '../lib/cardUtils';
import { formatEur, unitPrice } from '../lib/price';
import { Icon } from './Icon';

interface Row { key: string; onChoose: () => void; node: ReactNode }

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** `override` enthält den gewählten Vorschlag (State ist dann noch nicht aktualisiert). */
  onSubmit: (override?: string) => void;
  busy: boolean;
  /** Einträge für das leere, fokussierte Feld (gespeicherte/letzte Suchen) */
  recents?: { key: string; label: string; hint?: string; group: string; onChoose: () => void }[];
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<strong>{text.slice(i, i + q.length)}</strong>{text.slice(i + q.length)}</>;
}

/** Spotlight-artige Suche: große Leiste, Autocomplete mit Kartenbild, Typzeile und Preis. Enter sucht. */
export function SearchBar({ value, onChange, onSubmit, busy, recents = [] }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const { suggestions, loading, error } = useAutocomplete(value, open);
  const details = useSuggestionCards(open ? suggestions : []);
  const typed = value.trim().length >= 2;
  const showSuggestions = open && typed && (suggestions.length > 0 || loading || error !== null);
  const showRecents = open && !typed && recents.length > 0;
  const showList = showSuggestions || showRecents;

  const choose = (name: string) => { setOpen(false); setActive(-1); onChange(name); onSubmit(name); };

  const rows: Row[] = showSuggestions
    ? suggestions.map((s) => {
        const c = details.get(s.toLowerCase());
        const price = c ? unitPrice(c, 'nonfoil') : null;
        const img = c ? imageUrl(c, 0, 'small') : undefined;
        return {
          key: s, onChoose: () => choose(s),
          node: (
            <>
              <span className="sugg__img">{img && <img src={img} alt="" width={30} height={42} loading="lazy" />}</span>
              <span className="sugg__text">
                <span className="sugg__name"><Highlight text={c ? displayName(c) : s} query={value} /></span>
                <span className="sugg__type muted">{c ? frontTypeLine(c) : ' '}</span>
              </span>
              <span className="sugg__price num muted">{price ? formatEur(price.value) : ''}</span>
            </>
          ),
        };
      })
    : showRecents
      ? recents.map((r) => ({ key: r.key, onChoose: () => { setOpen(false); r.onChoose(); }, node: (<><span className="sugg__img sugg__img--icon"><Icon name={r.group === 'Gespeichert' ? 'bookmark' : 'clock'} /></span><span className="sugg__text"><span className="sugg__name">{r.label}</span>{r.hint && <span className="sugg__type muted">{r.hint}</span>}</span></>) }))
      : [];

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && rows.length > 0) { e.preventDefault(); setOpen(true); setActive((i) => (i + 1) % rows.length); }
    else if (e.key === 'ArrowUp' && rows.length > 0) { e.preventDefault(); setActive((i) => (i <= 0 ? rows.length - 1 : i - 1)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = showList ? rows[active] : undefined;
      if (picked) picked.onChoose(); else { setOpen(false); onSubmit(); }
    } else if (e.key === 'Escape') {
      // Esc schließt nur die Liste; das native Leeren des Suchfelds (type=search) verhindern
      if (showList) e.preventDefault();
      setOpen(false); setActive(-1);
    }
  };

  return (
    <div className="spotlight">
      <div className="searchfield searchfield--lg">
        <Icon name="search" />
        <input
          id="search-input" type="search" role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-label="Kartenname oder Scryfall-Suche" placeholder="Karte suchen oder Scryfall-Syntax, z. B. t:goblin c:r"
          value={value} autoComplete="off" enterKeyHint="search"
          onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKeyDown}
        />
        {busy && <span className="spinner" role="status" aria-label="Suche läuft" />}
        {value ? (
          <button type="button" className="searchfield__clear" aria-label="Suchfeld leeren" onMouseDown={(e) => e.preventDefault()}
            onClick={() => { onChange(''); document.getElementById('search-input')?.focus(); }}><Icon name="x" /></button>
        ) : <kbd className="searchfield__hint" aria-hidden="true">/</kbd>}
      </div>
      {showList && (
        <ul id={listId} role="listbox" className="sugg material" aria-label="Vorschläge">
          {showSuggestions && loading && rows.length === 0 && <li className="sugg__hint" role="presentation">Lade Vorschläge …</li>}
          {showSuggestions && error && <li className="sugg__hint sugg__hint--error" role="presentation">Vorschläge nicht verfügbar: {error}</li>}
          {showRecents && <li className="sugg__hint" role="presentation">Suchverlauf</li>}
          {rows.map((r, i) => (
            <li key={r.key} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={`sugg__row ${i === active ? 'is-active' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); r.onChoose(); }} onMouseEnter={() => setActive(i)}>
              {r.node}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
