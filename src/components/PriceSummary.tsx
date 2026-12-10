import { useEffect, useRef, useState } from 'react';
import { describeError, getCollection, isAbortError } from '../api/scryfall';
import { useCheapest } from '../hooks/useCheapest';
import { useDecks } from '../hooks/useDecks';
import { combineSums, formatEur, sumEntries, type PriceSum } from '../lib/price';

function Line({ label, sum }: { label: string; sum: PriceSum }) {
  return (
    <div className="pricesum__line">
      <dt>{label} <span className="muted">({sum.cards})</span></dt>
      <dd>
        <strong>{formatEur(sum.total)}</strong>
        {sum.missing > 0 && <span className="noprice"> · {sum.missing} {sum.missing === 1 ? 'Karte' : 'Karten'} ohne Preis</span>}
      </dd>
    </div>
  );
}

type Busy = { kind: 'refresh' | 'cheapest'; done: number; total: number } | null;

export function PriceSummary() {
  const { activeDeck, updateCards } = useDecks();
  const { forDeck } = useCheapest();
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);

  // Laufende Vorgänge abbrechen, wenn Deck gewechselt wird oder die Komponente verschwindet.
  useEffect(() => () => abort.current?.abort(), [activeDeck.id]);

  const all = [...activeDeck.commander, ...activeDeck.main, ...activeDeck.side];
  const mainSum = combineSums(sumEntries(activeDeck.commander), sumEntries(activeDeck.main));
  const sideSum = sumEntries(activeDeck.side);
  const totalSum = combineSums(mainSum, sideSum);
  const oldest = all.length > 0 ? Math.min(...all.map((e) => e.fetchedAt)) : null;

  const refresh = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setMessage(null);
    setBusy({ kind: 'refresh', done: 0, total: all.length });
    try {
      const ids = [...new Set(all.map((e) => e.card.id))].map((id) => ({ id }));
      const res = await getCollection(ids, {
        signal: ctrl.signal,
        fresh: true,
        onProgress: (done, total) => setBusy({ kind: 'refresh', done, total }),
      });
      updateCards(res.cards);
      setMessage({
        text: res.notFound.length > 0 ? `Preise aktualisiert, ${res.notFound.length} Karten wurden nicht gefunden.` : 'Preise aktualisiert.',
        error: res.notFound.length > 0,
      });
    } catch (e) {
      if (!isAbortError(e)) setMessage({ text: describeError(e), error: true });
    } finally {
      setBusy(null);
    }
  };

  const cheapest = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setMessage(null);
    try {
      const s = await forDeck((done, total) => setBusy({ kind: 'cheapest', done, total }), ctrl.signal);
      const parts = [
        `${s.replaced} umgestellt`,
        s.saving > 0 ? `Ersparnis ${formatEur(s.saving)}` : null,
        s.unchanged > 0 ? `${s.unchanged} bereits günstigste Version` : null,
        s.noPrice > 0 ? `${s.noPrice} ohne Preis` : null,
        s.errors > 0 ? `${s.errors} Fehler` : null,
      ].filter(Boolean);
      setMessage({ text: `${s.cancelled ? 'Abgebrochen: ' : 'Mindestpreis berechnet: '}${parts.join(' · ')}.`, error: s.errors > 0 });
    } catch (e) {
      setMessage({ text: describeError(e), error: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="pricesum" aria-label="Preise">
      <dl>
        <Line label="Main" sum={mainSum} />
        <Line label="Sideboard" sum={sideSum} />
        <Line label="Gesamt" sum={totalSum} />
      </dl>
      <p className="muted">Stand: {oldest ? new Date(oldest).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '–'}</p>
      <div className="pricesum__buttons">
        <button type="button" onClick={refresh} disabled={busy !== null || all.length === 0}>
          {busy?.kind === 'refresh' ? `Aktualisiere … ${busy.done}/${busy.total}` : 'Preise aktualisieren'}
        </button>
        <button type="button" onClick={cheapest} disabled={busy !== null || all.length === 0}>
          {busy?.kind === 'cheapest' ? `Berechne … ${busy.done}/${busy.total}` : 'Mindestpreis berechnen'}
        </button>
        {busy && <button type="button" onClick={() => abort.current?.abort()}>Abbrechen</button>}
      </div>
      {message && <p className={`notice ${message.error ? 'notice--error' : ''}`} role="status">{message.text}</p>}
      <p className="muted small">
        Preise stammen von Cardmarket über Scryfall, werden täglich aktualisiert und zeigen in der Regel den Trendpreis.
      </p>
    </section>
  );
}
