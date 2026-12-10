import { useMemo, useRef, useState } from 'react';
import { describeError, isAbortError } from '../api/scryfall';
import { useDecks } from '../hooks/useDecks';
import { formatDeckList, parseDeckList } from '../lib/deckParser';
import { resolveImport, type ImportResult } from '../lib/importDeck';

export function ImportExport() {
  const { activeDeck, addMany, createDeck } = useDecks();
  const [tab, setTab] = useState<'import' | 'export'>('import');
  const [text, setText] = useState('');
  const [asNew, setAsNew] = useState(false);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<(ImportResult & { imported: number }) | null>(null);
  const [withPrinting, setWithPrinting] = useState(true);
  const [copied, setCopied] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const exported = useMemo(() => formatDeckList(activeDeck, withPrinting), [activeDeck, withPrinting]);

  const doImport = async () => {
    const parsed = parseDeckList(text);
    setReport(null);
    setError(null);
    if (parsed.lines.length === 0) {
      setError('Keine Karten erkannt. Erwartetes Format: „4 Lightning Bolt“ oder „1 Sol Ring (C21) 263“.');
      if (parsed.unparsed.length > 0) setReport({ entries: { main: [], side: [], commander: [], maybe: [] }, notFound: [], fallbackPrint: [], unparsed: parsed.unparsed, imported: 0 });
      return;
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy({ done: 0, total: parsed.lines.length });
    try {
      const res = await resolveImport(parsed, { signal: ctrl.signal, onProgress: (done, total) => setBusy({ done, total }) });
      const imported = [...res.entries.main, ...res.entries.side, ...res.entries.commander, ...res.entries.maybe].reduce((n, e) => n + e.qty, 0);
      if (imported > 0) {
        if (asNew) createDeck('Importiertes Deck', res.entries);
        else addMany(activeDeck.id, res.entries);
      }
      setReport({ ...res, imported });
      if (res.notFound.length === 0 && res.unparsed.length === 0) setText('');
    } catch (e) {
      if (!isAbortError(e)) setError(describeError(e));
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exported);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Kopieren nicht möglich – markiere den Text und kopiere ihn manuell.');
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([exported], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDeck.name.replace(/[^\w\-]+/g, '_') || 'deck'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <details className="importexport">
      <summary>Import / Export</summary>
      <div className="tabs tabs--small" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'import'} onClick={() => setTab('import')}>Import</button>
        <button type="button" role="tab" aria-selected={tab === 'export'} onClick={() => setTab('export')}>Export</button>
      </div>

      {tab === 'import' ? (
        <div>
          <textarea
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'4 Lightning Bolt\n2 Counterspell (MH2) 267\n\nSideboard\n3 Negate'}
            aria-label="Deckliste einfügen"
          />
          <label className="inline">
            <input type="checkbox" checked={asNew} onChange={(e) => setAsNew(e.target.checked)} /> Als neues Deck importieren
          </label>
          <div className="inline">
            <button type="button" className="primary" onClick={doImport} disabled={busy !== null || text.trim() === ''}>
              {busy ? `Löse auf … ${busy.done}/${busy.total}` : 'Importieren'}
            </button>
            {busy && <button type="button" onClick={() => abort.current?.abort()}>Abbrechen</button>}
          </div>
          {error && <p className="notice notice--error" role="alert">{error}</p>}
          {report && (
            <div className="report" role="status">
              <p>{report.imported} Karten importiert.</p>
              {report.notFound.length > 0 && (
                <div className="notice notice--error">
                  <strong>Nicht gefunden ({report.notFound.length}):</strong>
                  <ul>{report.notFound.map((n) => <li key={n}>{n}</li>)}</ul>
                </div>
              )}
              {report.fallbackPrint.length > 0 && (
                <div className="notice">
                  <strong>Druck nicht gefunden, Standarddruck verwendet:</strong>
                  <ul>{report.fallbackPrint.map((n) => <li key={n}>{n}</li>)}</ul>
                </div>
              )}
              {report.unparsed.length > 0 && (
                <div className="notice notice--error">
                  <strong>Zeilen nicht erkannt:</strong>
                  <ul>{report.unparsed.map((n) => <li key={n}>{n}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div>
          <textarea rows={10} readOnly value={exported} aria-label="Exportierte Deckliste" onFocus={(e) => e.currentTarget.select()} />
          <label className="inline">
            <input type="checkbox" checked={withPrinting} onChange={(e) => setWithPrinting(e.target.checked)} /> Mit Edition und Nummer
          </label>
          <div className="inline">
            <button type="button" onClick={copy} disabled={exported === ''}>{copied ? 'Kopiert ✓' : 'Kopieren'}</button>
            <button type="button" onClick={download} disabled={exported === ''}>Als .txt herunterladen</button>
          </div>
          {exported === '' && <p className="muted empty">Das Deck ist leer.</p>}
          {error && <p className="notice notice--error" role="alert">{error}</p>}
        </div>
      )}
    </details>
  );
}
