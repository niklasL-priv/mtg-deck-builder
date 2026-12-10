import { useMemo, useState } from 'react';
import { useDecks } from '../hooks/useDecks';
import { downloadText, safeFilename } from '../lib/download';
import { formatDeckList } from '../lib/deckParser';
import { EXPORT_FORMATS, exportCsv, exportMtga, exportMtgo, type ExportFormat } from '../lib/exporters';
import { PrintView } from './PrintView';
import { ShareButton } from './ShareButton';

export function ExportPanel() {
  const { activeDeck } = useDecks();
  const [format, setFormat] = useState<ExportFormat>('plain');
  const [withPrinting, setWithPrinting] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  const text = useMemo(() => {
    switch (format) {
      case 'mtga': return exportMtga(activeDeck);
      case 'mtgo': return exportMtgo(activeDeck);
      case 'csv': return exportCsv(activeDeck);
      default: return formatDeckList(activeDeck, withPrinting);
    }
  }, [activeDeck, format, withPrinting]);
  const meta = EXPORT_FORMATS.find((f) => f.id === format) ?? (EXPORT_FORMATS[0] as (typeof EXPORT_FORMATS)[number]);
  const empty = activeDeck.main.length + activeDeck.side.length + activeDeck.commander.length + activeDeck.maybe.length === 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Kopieren nicht möglich – markiere den Text und kopiere ihn manuell.');
    }
  };

  return (
    <div>
      <label className="inline">Format
        <select value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
          {EXPORT_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>
      <textarea rows={10} readOnly value={text} aria-label="Exportierte Deckliste" onFocus={(e) => e.currentTarget.select()} />
      {format === 'plain' && (
        <label className="switch"><input type="checkbox" checked={withPrinting} onChange={(e) => setWithPrinting(e.target.checked)} /> Mit Edition und Nummer</label>
      )}
      {format === 'mtga' && <p className="muted small">Das Maybeboard wird nicht exportiert. Karten aus nicht auf Arena verfügbaren Sets kann Arena nicht importieren.</p>}
      {format === 'mtgo' && <p className="muted small">Commander stehen bei MTGO im Sideboard; das Maybeboard wird nicht exportiert.</p>}
      <div className="inline">
        <button type="button" className="btn" onClick={copy} disabled={empty}>{copied ? 'Kopiert ✓' : 'Kopieren'}</button>
        <button type="button" className="btn" onClick={() => downloadText(`${safeFilename(activeDeck.name)}.${meta.ext}`, text, meta.mime)} disabled={empty}>Als .{meta.ext} herunterladen</button>
        <button type="button" className="btn" onClick={() => setPrinting(true)} disabled={empty}>Druckansicht / Proxys</button>
        <ShareButton onError={setError} />
      </div>
      {empty && <p className="muted empty">Das Deck ist leer.</p>}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {printing && <PrintView deck={activeDeck} onClose={() => setPrinting(false)} />}
    </div>
  );
}
