import { useEffect, useMemo, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { describeError, getPrints, isAbortError } from '../api/scryfall';
import { useDecks } from '../hooks/useDecks';
import { formatEur, unitPrice } from '../lib/price';
import type { DeckEntry, Zone } from '../types/deck';
import type { Card } from '../types/scryfall';

interface Props {
  zone: Zone;
  entry: DeckEntry;
  onClose: () => void;
}

const FINISH_LABEL = { nonfoil: 'Normal', foil: 'Foil', etched: 'Etched' } as const;

/** Auswahl des konkreten Drucks (Edition) für einen Deckeintrag. */
export function PrintPicker({ zone, entry, onClose }: Props) {
  const { replaceCard } = useDecks();
  const [prints, setPrints] = useState<Card[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [reload, setReload] = useState(0);

  const boxRef = useRef<HTMLDivElement>(null);
  useDialogFocus(boxRef);
  useEffect(() => {
    const ctrl = new AbortController();
    setState('loading');
    getPrints(entry.card.name, ctrl.signal).then(
      (list) => {
        const priced = (c: Card) => unitPrice(c, entry.finish)?.value ?? null;
        setPrints([...list].sort((a, b) => {
          const pa = priced(a); const pb = priced(b);
          if (pa !== null && pb !== null) return pa - pb;
          if (pa !== null) return -1;
          if (pb !== null) return 1;
          return (b.released_at ?? '').localeCompare(a.released_at ?? '');
        }));
        setState('ready');
      },
      (e: unknown) => {
        if (isAbortError(e)) return;
        setError(describeError(e));
        setState('error');
      },
    );
    return () => ctrl.abort();
  }, [entry.card.name, entry.finish, reload]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? prints.filter((c) => `${c.set_name} ${c.set} ${c.collector_number}`.toLowerCase().includes(f)) : prints;
  }, [prints, filter]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={`Druck wählen: ${entry.card.name}`} onClick={onClose}>
      <div ref={boxRef} className="modal__box modal__box--col" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal__close" onClick={onClose} aria-label="Schließen">✕</button>
        <h2>Druck wählen: {entry.card.name}</h2>
        <input autoFocus type="search" placeholder="Edition oder Nummer filtern …" aria-label="Drucke filtern" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {state === 'loading' && <p className="state" role="status"><span className="spinner" aria-hidden /> Lade Drucke …</p>}
        {state === 'error' && (
          <div className="state state--error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setReload((n) => n + 1)}>Erneut versuchen</button>
          </div>
        )}
        {state === 'ready' && (
          shown.length === 0 ? <p className="muted empty">Keine passenden Drucke.</p> : (
            <ul className="prints">
              {shown.map((c) => {
                const p = unitPrice(c, entry.finish);
                const current = c.id === entry.card.id;
                return (
                  <li key={c.id}>
                    <button type="button" className={current ? 'is-current' : ''} onClick={() => { if (!current) replaceCard(zone, entry.card.id, c); onClose(); }}>
                      <img className="setsymbol" src={`https://svgs.scryfall.io/sets/${encodeURIComponent(c.set)}.svg`} alt="" width={20} height={20} loading="lazy"
                        onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                      <span className="prints__name">{c.set_name} <span className="muted">({c.set.toUpperCase()}) #{c.collector_number}</span></span>
                      <span className="muted prints__meta">{c.released_at?.slice(0, 4)} · {(c.finishes ?? ['nonfoil']).map((f) => FINISH_LABEL[f]).join('/')}</span>
                      <span className="prints__price">{p ? formatEur(p.value) : <span className="noprice">kein Preis</span>}</span>
                      {current && <span className="prints__current">aktuell</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        )}
        <p className="muted small">Preise sortiert aufsteigend für den gewählten Finish ({FINISH_LABEL[entry.finish]}).</p>
      </div>
    </div>
  );
}
