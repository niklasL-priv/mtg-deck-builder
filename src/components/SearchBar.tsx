import { useId, useState, type KeyboardEvent } from 'react';
import { useAutocomplete } from '../hooks/useAutocomplete';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** `override` enthält den gewählten Vorschlag (State ist dann noch nicht aktualisiert). */
  onSubmit: (override?: string) => void;
  busy: boolean;
}

export function SearchBar({ value, onChange, onSubmit, busy }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const { suggestions, loading, error } = useAutocomplete(value, open);
  const showList = open && value.trim().length >= 2 && (suggestions.length > 0 || loading || error !== null);

  const choose = (name: string) => {
    setOpen(false);
    setActive(-1);
    onChange(name);
    onSubmit(name);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = showList ? suggestions[active] : undefined;
      if (picked) choose(picked);
      else {
        setOpen(false);
        onSubmit();
      }
    } else if (e.key === 'Escape') {
      // Esc schließt nur die Vorschläge; das native Leeren des Suchfelds (type=search) verhindern
      if (showList) e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="searchbar">
      <input
        id="search-input"
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label="Kartenname oder Scryfall-Suche"
        placeholder="Kartenname oder Scryfall-Syntax, z. B. t:goblin c:r"
        value={value}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <button type="button" className="primary" onClick={() => { setOpen(false); onSubmit(); }} disabled={busy}>
        {busy ? 'Suche …' : 'Suchen'}
      </button>
      {showList && (
        <ul id={listId} role="listbox" className="searchbar__list">
          {loading && suggestions.length === 0 && <li className="searchbar__hint">Lade Vorschläge …</li>}
          {error && <li className="searchbar__hint searchbar__hint--error">Vorschläge nicht verfügbar: {error}</li>}
          {suggestions.map((s, i) => (
            <li
              key={s}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'is-active' : ''}
              // mouseDown statt click, damit das Blur-Event die Liste nicht vorher schließt
              onMouseDown={(e) => { e.preventDefault(); choose(s); }}
              onMouseEnter={() => setActive(i)}
            >
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
