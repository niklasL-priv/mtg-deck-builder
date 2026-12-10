import { useEffect, useRef, useState } from 'react';
import { describeError } from '../api/scryfall';
import { useCheapest } from '../hooks/useCheapest';
import { useDecks } from '../hooks/useDecks';
import { useCollection } from '../hooks/useCollection';
import { isStale } from '../lib/pwa';
import { useRefreshCards } from '../hooks/useRefreshCards';
import { buySummary } from '../lib/collection';
import { combineSums, formatEur, sumEntries, type PriceSum } from '../lib/price';

function Line({ label, sum, note }: { label: string; sum: PriceSum; note?: string }) {
  return (
    <div className="pricesum__line">
      <dt>{label} <span className="muted">({sum.cards})</span>{note && <span className="muted small"> {note}</span>}</dt>
      <dd>
        <strong>{formatEur(sum.total)}</strong>
        {sum.missing > 0 && <span className="noprice"> · {sum.missing} {sum.missing === 1 ? 'Karte' : 'Karten'} ohne Preis</span>}
      </dd>
    </div>
  );
}

export function PriceSummary() {
  const { activeDeck } = useDecks();
  const { forDeck } = useCheapest();
  const refresh = useRefreshCards();
  const collection = useCollection();
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), [activeDeck.id]);

  const played = [...activeDeck.commander, ...activeDeck.main, ...activeDeck.side];
  const mainSum = combineSums(sumEntries(activeDeck.commander), sumEntries(activeDeck.main));
  const sideSum = sumEntries(activeDeck.side);
  const totalSum = combineSums(mainSum, sideSum);
  const maybeSum = sumEntries(activeDeck.maybe);
  const buy = collection.items.length > 0 ? buySummary(played, collection.owned) : null;
  const all = [...played, ...activeDeck.maybe];
  const oldest = all.length > 0 ? Math.min(...all.map((e) => e.fetchedAt)) : null;
  const working = busy !== null || refresh.busy !== null;

  const cheapest = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setMessage(null);
    try {
      const s = await forDeck((done, total) => setBusy({ done, total }), ctrl.signal);
      const parts = [
        `${s.replaced} umgestellt`,
        s.saving > 0 ? `Ersparnis ${formatEur(s.saving)}` : null,
        s.unchanged > 0 ? `${s.unchanged} bereits günstigste Version` : null,
        s.noPrice > 0 ? `${s.noPrice} ohne Preis` : null,
        s.errors > 0 ? `${s.errors} Fehler` : null,
      ].filter(Boolean);
      setMessage({ text: `${s.cancelled ? 'Abgebrochen: ' : 'Mindestpreis berechnet: '}${parts.join(' · ')}. (Mit Strg+Z rückgängig)`, error: s.errors > 0 });
    } catch (e) {
      setMessage({ text: describeError(e), error: true });
    } finally {
      setBusy(null);
    }
  };

  const shownMessage = message ?? refresh.message;

  return (
    <section className="pricesum" aria-label="Preise">
      <dl>
        <Line label="Main" sum={mainSum} note={activeDeck.commander.length > 0 ? 'inkl. Commander' : undefined} />
        <Line label="Sideboard" sum={sideSum} />
        <Line label="Gesamt" sum={totalSum} />
        {activeDeck.maybe.length > 0 && <Line label="Maybeboard" sum={maybeSum} note="nicht im Gesamtpreis" />}
      </dl>
      {buy && <p className="pricesum__buy">Noch zu kaufen: <strong>{formatEur(buy.cost)}</strong> <span className="muted">({buy.missingCount} Karten fehlen in deiner Sammlung)</span></p>}
      <p className="muted">Stand: {oldest ? new Date(oldest).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '–'}
        {oldest !== null && isStale(oldest) && <strong className="stale"> · Preise veraltet (älter als 7 Tage)</strong>}
      </p>
      <div className="pricesum__buttons">
        <button type="button" onClick={refresh.refresh} disabled={working || !refresh.hasCards}>
          {refresh.busy ? `Aktualisiere … ${refresh.busy.done}/${refresh.busy.total}` : 'Preise aktualisieren'}
        </button>
        <button type="button" onClick={cheapest} disabled={working || played.length === 0}>
          {busy ? `Berechne … ${busy.done}/${busy.total}` : 'Mindestpreis berechnen'}
        </button>
        {working && <button type="button" onClick={() => { abort.current?.abort(); refresh.cancel(); }}>Abbrechen</button>}
      </div>
      {shownMessage && <p className={`notice ${shownMessage.error ? 'notice--error' : ''}`} role="status">{shownMessage.text}</p>}
      <p className="muted small">
        Preise stammen von Cardmarket über Scryfall, werden täglich aktualisiert und zeigen in der Regel den Trendpreis.
        Etched-Karten werden mit dem Foil-Preis bewertet (Scryfall liefert keinen EUR-Etched-Preis).
      </p>
    </section>
  );
}
