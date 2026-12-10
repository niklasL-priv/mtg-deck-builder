import { useEffect, useRef, useState } from 'react';
import { describeError } from '../api/scryfall';
import { useCheapest } from '../hooks/useCheapest';
import { useCollection } from '../hooks/useCollection';
import { useDecks } from '../hooks/useDecks';
import { useRefreshCards } from '../hooks/useRefreshCards';
import { buySummary } from '../lib/collection';
import { countCards } from '../lib/deckStats';
import { FORMAT_ORDER, FORMAT_RULES } from '../lib/formatRules';
import { combineSums, formatEur, sumEntries } from '../lib/price';
import { isStale } from '../lib/pwa';
import type { FormatId } from '../types/deck';
import { DeckName } from './DeckName';
import { Icon } from './Icon';
import { Popover } from './Popover';
import { useToast } from './Toast';

function Line({ label, cards, total, missing }: { label: string; cards: number; total: number; missing: number }) {
  return (
    <div className="kvline">
      <dt>{label} <span className="muted">({cards})</span></dt>
      <dd className="num">{formatEur(total)}{missing > 0 && <span className="noprice"> · {missing} ohne Preis</span>}</dd>
    </div>
  );
}

/** Kopf des Deckpanels: Name, Format, Kartenanzahl, Gesamtpreis groß, Preisaktionen. */
export function DeckHeader() {
  const { activeDeck, setFormat } = useDecks();
  const { forDeck } = useCheapest();
  const refresh = useRefreshCards();
  const collection = useCollection();
  const toast = useToast();
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), [activeDeck.id]);

  const lastMessage = useRef<unknown>(null);
  useEffect(() => {
    if (refresh.message && refresh.message !== lastMessage.current) {
      lastMessage.current = refresh.message;
      toast.show(refresh.message.text, { kind: refresh.message.error ? 'error' : 'info' });
    }
  }, [refresh.message, toast]);

  const played = [...activeDeck.commander, ...activeDeck.main, ...activeDeck.side];
  const mainSum = combineSums(sumEntries(activeDeck.commander), sumEntries(activeDeck.main));
  const sideSum = sumEntries(activeDeck.side);
  const totalSum = combineSums(mainSum, sideSum);
  const maybeSum = sumEntries(activeDeck.maybe);
  const buy = collection.items.length > 0 ? buySummary(played, collection.owned) : null;
  const all = [...played, ...activeDeck.maybe];
  const oldest = all.length > 0 ? Math.min(...all.map((e) => e.fetchedAt)) : null;
  const working = busy !== null || refresh.busy !== null;
  const size = countCards(played);

  const cheapest = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const s = await forDeck((done, total) => setBusy({ done, total }), ctrl.signal);
      const parts = [`${s.replaced} umgestellt`, s.saving > 0 ? `Ersparnis ${formatEur(s.saving)}` : null, s.noPrice > 0 ? `${s.noPrice} ohne Preis` : null, s.errors > 0 ? `${s.errors} Fehler` : null].filter(Boolean);
      toast.show(`${s.cancelled ? 'Abgebrochen: ' : 'Mindestpreis berechnet: '}${parts.join(' · ')}`, { kind: s.errors > 0 ? 'error' : 'info', ms: 6000 });
    } catch (e) {
      toast.show(describeError(e), { kind: 'error' });
    } finally { setBusy(null); }
  };

  const progress = refresh.busy ? `Aktualisiere … ${refresh.busy.done}/${refresh.busy.total}` : busy ? `Berechne … ${busy.done}/${busy.total}` : null;

  return (
    <header className="deckhead">
      <DeckName className="deckhead__name" />
      <div className="deckhead__meta">
        <Popover label="Format wählen" trigger={({ toggle, aria }) => (
          <button type="button" className="pill pill--accent pill--btn" onClick={toggle} {...aria}>{FORMAT_RULES[activeDeck.format].label}<Icon name="chevronDown" className="icon--sm" /></button>
        )}>
          {(close) => (
            <>
              <h3 className="pop__title">Format</h3>
              <ul className="menu-list" role="listbox" aria-label="Format">
                {FORMAT_ORDER.map((f) => (
                  <li key={f}><button type="button" role="option" aria-selected={f === activeDeck.format} className="menu__item" onClick={() => { setFormat(f as FormatId); close(); }}>
                    <span>{FORMAT_RULES[f].label}</span>{f === activeDeck.format && <Icon name="check" className="menu__check" />}
                  </button></li>
                ))}
              </ul>
            </>
          )}
        </Popover>
        <span className="muted num">{size} {size === 1 ? 'Karte' : 'Karten'}</span>
      </div>
      <div className="deckhead__priceRow">
        <p className="deckhead__price num" aria-label={`Gesamtpreis ${formatEur(totalSum.total)}`}>{formatEur(totalSum.total)}</p>
        <Popover label="Preisdetails" align="end" trigger={({ toggle, aria }) => (
          <button type="button" className="btn btn--icon" onClick={toggle} aria-label="Preisdetails und Aktionen" title="Preisdetails" {...aria}>{working ? <span className="spinner" /> : <Icon name="more" />}</button>
        )}>
          <h3 className="pop__title">Preise</h3>
          <dl className="kv">
            <Line label="Main" cards={mainSum.cards} total={mainSum.total} missing={mainSum.missing} />
            <Line label="Sideboard" cards={sideSum.cards} total={sideSum.total} missing={sideSum.missing} />
            <Line label="Gesamt" cards={totalSum.cards} total={totalSum.total} missing={totalSum.missing} />
            {activeDeck.maybe.length > 0 && <Line label="Maybeboard (nicht im Preis)" cards={maybeSum.cards} total={maybeSum.total} missing={maybeSum.missing} />}
          </dl>
          <div className="stack">
            <button type="button" className="btn" onClick={refresh.refresh} disabled={working || !refresh.hasCards}><Icon name="refresh" /> Preise aktualisieren</button>
            <button type="button" className="btn" onClick={cheapest} disabled={working || played.length === 0}><Icon name="swap" /> Mindestpreis berechnen</button>
            {working && <button type="button" className="btn btn--plain" onClick={() => { abort.current?.abort(); refresh.cancel(); }}>Abbrechen</button>}
          </div>
          <p className="muted small">Preise: Cardmarket über Scryfall, in der Regel der Trendpreis. Etched wird mit dem Foil-Preis bewertet.</p>
        </Popover>
      </div>
      <p className="deckhead__sub muted small">
        {progress ?? (
          <>
            {totalSum.missing > 0 && <><span className="noprice">{totalSum.missing} {totalSum.missing === 1 ? 'Karte' : 'Karten'} ohne Preis</span> · </>}
            Stand: {oldest ? new Date(oldest).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '–'}
            {oldest !== null && isStale(oldest) && <strong className="stale"> · veraltet</strong>}
            {buy && <> · Noch zu kaufen: <strong className="num">{formatEur(buy.cost)}</strong></>}
          </>
        )}
      </p>
    </header>
  );
}
