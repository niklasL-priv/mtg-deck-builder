import { useEffect, useMemo, useState } from 'react';
import { describeError, isAbortError } from '../api/scryfall';
import { useDecks, type ZoneEntries } from '../hooks/useDecks';
import { parseDeckList } from '../lib/deckParser';
import { groupEntries, countCards } from '../lib/deckStats';
import { FORMAT_RULES } from '../lib/formatRules';
import { resolveImport, type ImportResult } from '../lib/importDeck';
import { formatEur, sumEntries, combineSums } from '../lib/price';
import { decodeShare, type SharePayload } from '../lib/share';
import { validateDeck } from '../lib/validation';
import { displayName } from '../lib/cardUtils';
import type { Deck, Zone } from '../types/deck';
import { HoverCard } from './HoverCard';

type State =
  | { phase: 'loading'; done: number; total: number }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; payload: SharePayload; result: ImportResult };

const ZONES: { zone: Zone; label: string }[] = [
  { zone: 'commander', label: 'Commander' }, { zone: 'main', label: 'Main Deck' }, { zone: 'side', label: 'Sideboard' }, { zone: 'maybe', label: 'Maybeboard' },
];

/** Schreibgeschützte Ansicht eines per Link geteilten Decks mit „Kopie speichern“. */
export function SharedDeckView({ token, onClose }: { token: string; onClose: () => void }) {
  const { createDeck } = useDecks();
  const [state, setState] = useState<State>({ phase: 'loading', done: 0, total: 0 });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ phase: 'loading', done: 0, total: 0 });
    (async () => {
      const payload = await decodeShare(token);
      if (!payload) { setState({ phase: 'error', message: 'Der Link ist ungültig oder beschädigt.' }); return; }
      const parsed = parseDeckList(payload.t);
      if (parsed.lines.length === 0) { setState({ phase: 'error', message: 'Das geteilte Deck enthält keine Karten.' }); return; }
      const result = await resolveImport(parsed, { signal: ctrl.signal, onProgress: (done, total) => setState({ phase: 'loading', done, total }) });
      setState({ phase: 'ready', payload, result });
    })().catch((e: unknown) => { if (!isAbortError(e)) setState({ phase: 'error', message: describeError(e) }); });
    return () => ctrl.abort();
  }, [token, retry]);

  const view = useMemo(() => {
    if (state.phase !== 'ready') return null;
    const entries: ZoneEntries = state.result.entries;
    const deck: Pick<Deck, 'format' | 'main' | 'side' | 'commander'> = { format: state.payload.f, main: entries.main, side: entries.side, commander: entries.commander };
    return { entries, validation: validateDeck(deck), sum: combineSums(sumEntries(entries.commander), sumEntries(entries.main), sumEntries(entries.side)) };
  }, [state]);

  const save = () => {
    if (state.phase !== 'ready') return;
    createDeck(`${state.payload.n} (Kopie)`, state.result.entries, state.payload.f);
    onClose();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Geteiltes Deck" onClick={onClose}>
      <div className="modal__box modal__box--col shared" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal__close" onClick={onClose} aria-label="Schließen">✕</button>
        <p className="muted small">Geteiltes Deck · schreibgeschützt</p>
        {state.phase === 'loading' && <p className="state" role="status"><span className="spinner" aria-hidden /> Lade Karten … {state.total > 0 && `${state.done}/${state.total}`}</p>}
        {state.phase === 'error' && (
          <div className="state state--error" role="alert">
            <p>{state.message}</p>
            <button type="button" onClick={() => setRetry((n) => n + 1)}>Erneut versuchen</button>
          </div>
        )}
        {state.phase === 'ready' && view && (
          <>
            <h2>{state.payload.n}</h2>
            <p>
              {FORMAT_RULES[state.payload.f].label} · <span className={`light light--${view.validation.status}`}><span className="light__dot" aria-hidden /> {view.validation.status === 'ok' ? 'gültig' : `${view.validation.violations.length} Hinweis(e)`}</span>
              {' '}· {formatEur(view.sum.total)}{view.sum.missing > 0 && <span className="noprice"> · {view.sum.missing} ohne Preis</span>}
            </p>
            {state.result.notFound.length > 0 && <p className="notice notice--error">Nicht gefunden: {state.result.notFound.join(', ')}</p>}
            <div className="shared__lists">
              {ZONES.filter(({ zone }) => view.entries[zone].length > 0).map(({ zone, label }) => (
                <section key={zone}>
                  <h3>{label} <span className="muted">({countCards(view.entries[zone])})</span></h3>
                  {groupEntries(view.entries[zone]).map((g) => (
                    <div key={g.group}>
                      <h4>{g.label} <span className="muted">({g.count})</span></h4>
                      <ul className="textlist">{g.entries.map((e) => (
                        <li key={e.card.id} className="textline"><span className="textline__qty">{e.qty}</span> <HoverCard card={e.card}><span tabIndex={0}>{displayName(e.card)}</span></HoverCard></li>
                      ))}</ul>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            <div className="inline">
              <button type="button" className="primary" onClick={save}>Kopie speichern</button>
              <button type="button" onClick={onClose}>Schließen</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
