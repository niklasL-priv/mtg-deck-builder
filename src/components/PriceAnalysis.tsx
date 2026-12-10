import { useEffect, useRef, useState } from 'react';
import { describeError, getPrints, isAbortError } from '../api/scryfall';
import { useDecks } from '../hooks/useDecks';
import { usePriceHistory } from '../hooks/usePriceHistory';
import { playedEntries } from '../lib/deckOps';
import { cheapestPrint, formatEur, sumEntries } from '../lib/price';
import { diffSnapshots, type Snapshot } from '../lib/priceHistory';
import { simulateCheapest, topCards, totalsByType } from '../lib/priceStats';
import type { Card } from '../types/scryfall';

function Bar({ share }: { share: number }) {
  return <span className="bar"><span className="bar__fill" style={{ width: `${Math.max(1, Math.round(share * 100))}%` }} /></span>;
}

function Sparkline({ data }: { data: Snapshot[] }) {
  const w = 300; const h = 90; const pad = 8;
  const totals = data.map((d) => d.total);
  const min = Math.min(...totals); const max = Math.max(...totals);
  const x = (i: number) => (data.length === 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (data.length - 1));
  const y = (v: number) => h - pad - ((v - min) / (max - min || 1)) * (h - 2 * pad);
  const label = `Deckkosten von ${formatEur(totals[0] ?? 0)} bis ${formatEur(totals[totals.length - 1] ?? 0)} in ${data.length} Ständen`;
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <polyline fill="none" stroke="currentColor" strokeWidth="2" points={data.map((d, i) => `${x(i)},${y(d.total)}`).join(' ')} />
      {data.map((d, i) => (
        <circle key={d.t} cx={x(i)} cy={y(d.total)} r="3.5" fill="currentColor">
          <title>{new Date(d.t).toLocaleString('de-DE')}: {formatEur(d.total)}</title>
        </circle>
      ))}
    </svg>
  );
}

function PriceHistoryView({ deckId }: { deckId: string }) {
  const { get, clear } = usePriceHistory();
  const data = get(deckId);
  if (data.length === 0) {
    return <p className="muted empty">Noch kein Verlauf. Bei jedem „Preise aktualisieren“ wird die Decksumme gespeichert.</p>;
  }
  const last = data[data.length - 1] as Snapshot;
  const prev = data[data.length - 2];
  const changes = prev ? diffSnapshots(prev, last) : [];
  return (
    <>
      <Sparkline data={data} />
      <p className="muted small">{data.length} Stände · zuletzt {new Date(last.t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}: <strong>{formatEur(last.total)}</strong>
        {prev && <> ({last.total >= prev.total ? '+' : '−'}{formatEur(Math.abs(Math.round((last.total - prev.total) * 100) / 100))} seit {new Date(prev.t).toLocaleDateString('de-DE')})</>}</p>
      {prev && (changes.length === 0
        ? <p className="muted small">Keine Preisänderungen seit dem letzten Stand.</p>
        : (
          <>
            <h5>Größte Veränderungen seit dem letzten Stand</h5>
            <ul className="changes">
              {changes.map((c) => (
                <li key={c.name} className={c.delta > 0 ? 'chg--up' : 'chg--down'}>
                  <span aria-hidden>{c.delta > 0 ? '▲' : '▼'}</span> {c.name}: {formatEur(c.from)} → {formatEur(c.to)} <span className="muted">(Summe {c.impact > 0 ? '+' : '−'}{formatEur(Math.abs(c.impact))})</span>
                </li>
              ))}
            </ul>
          </>
        ))}
      <button type="button" className="link" onClick={() => { if (window.confirm('Preisverlauf dieses Decks löschen?')) clear(deckId); }}>Verlauf löschen</button>
    </>
  );
}

type Mode = 'current' | 'cheapest';

export default function PriceAnalysis() {
  const { activeDeck } = useDecks();
  const played = playedEntries(activeDeck);
  const [mode, setMode] = useState<Mode>('current');
  const prints = useRef(new Map<string, Card[]>());
  const [, bump] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const namesKey = [...new Set(played.map((e) => e.card.name))].sort().join('|');
  useEffect(() => {
    if (mode !== 'cheapest') return;
    const todo = [...new Set(played.map((e) => e.card.name))].filter((n) => !prints.current.has(n));
    if (todo.length === 0) return;
    const ctrl = new AbortController();
    setError(null);
    (async () => {
      for (const [i, name] of todo.entries()) {
        setProgress({ done: i, total: todo.length });
        prints.current.set(name, await getPrints(name, ctrl.signal));
        bump((n) => n + 1);
      }
      setProgress(null);
    })().catch((e: unknown) => {
      if (isAbortError(e)) return;
      setProgress(null);
      setError(describeError(e));
    });
    return () => ctrl.abort();
    // played wird über namesKey abgebildet
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, namesKey, retry]);

  const sim = simulateCheapest(played, (e) => cheapestPrint(prints.current.get(e.card.name) ?? [], e.finish));
  const zones = [
    { label: 'Main (inkl. Commander)', sum: sumEntries([...activeDeck.commander, ...activeDeck.main]) },
    { label: 'Sideboard', sum: sumEntries(activeDeck.side) },
    { label: 'Maybeboard (nicht im Gesamtpreis)', sum: sumEntries(activeDeck.maybe) },
  ];
  const cats = totalsByType(played);
  const catMax = Math.max(0.01, ...cats.map((c) => c.total));
  const top = topCards(played);

  return (
    <div className="analysis">
      <h4>Gesamtsumme</h4>
      <div role="radiogroup" aria-label="Preisbasis" className="inline">
        <label className="inline"><input type="radio" name="pmode" checked={mode === 'current'} onChange={() => setMode('current')} /> Aktueller Druck</label>
        <label className="inline"><input type="radio" name="pmode" checked={mode === 'cheapest'} onChange={() => setMode('cheapest')} /> Günstigster Druck</label>
      </div>
      {mode === 'cheapest' && progress && <p className="muted" role="status"><span className="spinner" aria-hidden /> Lade Drucke … {progress.done}/{progress.total}</p>}
      {error && <p className="notice notice--error" role="alert">{error} <button type="button" className="link" onClick={() => setRetry((n) => n + 1)}>Erneut versuchen</button></p>}
      <p className="analysis__total">
        {formatEur(mode === 'current' ? sim.current.total : sim.cheapest.total)}
        {(mode === 'current' ? sim.current.missing : sim.cheapest.missing) > 0 && <span className="noprice"> · {mode === 'current' ? sim.current.missing : sim.cheapest.missing} Karten ohne Preis</span>}
      </p>
      {mode === 'cheapest' && !progress && !error && (
        <p className="muted small">{sim.saving > 0 ? `Ersparnis gegenüber aktuellen Drucken: ${formatEur(sim.saving)}. ` : 'Aktuelle Drucke sind bereits die günstigsten. '}Das Deck bleibt unverändert; zum Umstellen „Mindestpreis berechnen“ nutzen.</p>
      )}

      <h4>Nach Bereich</h4>
      <dl className="kv">{zones.map((z) => (<div key={z.label}><dt>{z.label} <span className="muted">({z.sum.cards})</span></dt><dd>{formatEur(z.sum.total)}</dd></div>))}</dl>

      <h4>Nach Kategorie</h4>
      {cats.length === 0 ? <p className="muted empty">Keine Karten.</p> : (
        <table className="table"><tbody>{cats.map((c) => (
          <tr key={c.label}><th scope="row">{c.label} <span className="muted">({c.cards})</span></th><td><Bar share={c.total / catMax} /></td><td className="num">{formatEur(c.total)}</td></tr>
        ))}</tbody></table>
      )}

      <h4>Teuerste Karten</h4>
      {top.length === 0 ? <p className="muted empty">Keine Karten mit Preis.</p> : (
        <table className="table"><tbody>{top.map((c, i) => (
          <tr key={c.name}><th scope="row">{i + 1}. {c.name} <span className="muted">×{c.qty}</span></th><td><Bar share={c.share} /></td><td className="num">{formatEur(c.total)} <span className="muted">({Math.round(c.share * 100)} %)</span></td></tr>
        ))}</tbody></table>
      )}

      <h4>Preisverlauf</h4>
      <PriceHistoryView deckId={activeDeck.id} />
    </div>
  );
}
