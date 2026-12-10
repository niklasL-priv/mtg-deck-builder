import { useState } from 'react';
import { useCollection } from '../hooks/useCollection';
import { useDecks } from '../hooks/useDecks';
import { applyRestore, createBackup, parseBackup, planRestore, type ParsedBackup, type PlanItem, type Resolution } from '../lib/backup';
import { downloadText } from '../lib/download';

type Incoming = Extract<ParsedBackup, { ok: true }>;
type CollectionMode = 'merge' | 'replace' | 'skip';

export function BackupPanel() {
  const { decks, restoreDecks } = useDecks();
  const collection = useCollection();
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, Resolution>>({});
  const [colMode, setColMode] = useState<CollectionMode>('merge');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const readFile = async (file: File) => {
    const r = parseBackup(await file.text());
    if (!r.ok) { setIncoming(null); setMessage({ text: r.error, error: true }); return; }
    const p = planRestore(decks, r.decks);
    setIncoming(r);
    setPlan(p);
    setResolutions(Object.fromEntries(p.filter((x) => x.status === 'conflict').map((x) => [x.deck.id, 'copy' as Resolution])));
    setColMode(r.items.length === 0 ? 'skip' : 'merge');
    setMessage(null);
  };

  const restore = () => {
    if (!incoming) return;
    const id = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
    restoreDecks(applyRestore(decks, plan, resolutions, id));
    if (colMode === 'replace') collection.replaceAll(incoming.items);
    else if (colMode === 'merge') collection.importItems(incoming.items);
    setMessage({ text: `Wiederhergestellt: ${plan.filter((p) => p.status !== 'same').length} Deck(s) verarbeitet, ${plan.filter((p) => p.status === 'same').length} unverändert.`, error: false });
    setIncoming(null);
  };

  const conflicts = plan.filter((p) => p.status === 'conflict');

  return (
    <div>
      <p className="muted small">Sichert alle Decks und deine Sammlung in einer JSON-Datei (Preisverlauf und UI-Einstellungen sind nicht enthalten).</p>
      <div className="inline">
        <button type="button" className="btn btn--primary" onClick={() => downloadText(`mtg-backup-${new Date().toISOString().slice(0, 10)}.json`, createBackup(decks, collection.items), 'application/json')}>
          Backup herunterladen ({decks.length} Decks, {collection.items.length} Sammlungseinträge)
        </button>
        <label className="filebtn">Backup wiederherstellen …
          <input type="file" accept=".json,application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) await readFile(f); e.target.value = ''; }} />
        </label>
      </div>
      {incoming && (
        <div className="report">
          <p><strong>Backup vom {incoming.exportedAt ? new Date(incoming.exportedAt).toLocaleString('de-DE') : 'unbekanntem Datum'}:</strong> {plan.length} Deck(s), {incoming.items.length} Sammlungseinträge.</p>
          <ul className="history">
            {plan.map((p) => (
              <li key={p.deck.id}>
                <span>{p.deck.name}</span>
                {p.status === 'new' && <span className="own own--ok">neu</span>}
                {p.status === 'same' && <span className="muted small">unverändert</span>}
                {p.status === 'conflict' && (
                  <label className="inline">
                    <span className="own own--miss">Konflikt mit „{p.existing?.name}“</span>
                    <select aria-label={`Konfliktlösung für ${p.deck.name}`} value={resolutions[p.deck.id] ?? 'copy'} onChange={(e) => setResolutions((r) => ({ ...r, [p.deck.id]: e.target.value as Resolution }))}>
                      <option value="copy">Als Kopie behalten</option>
                      <option value="overwrite">Vorhandenes überschreiben</option>
                      <option value="skip">Überspringen</option>
                    </select>
                  </label>
                )}
              </li>
            ))}
          </ul>
          {conflicts.length > 0 && <p className="muted small">Gleiche Deck-ID, aber anderer Inhalt: Standard ist „Als Kopie“, damit nichts verloren geht.</p>}
          <label className="inline">Sammlung
            <select value={colMode} onChange={(e) => setColMode(e.target.value as CollectionMode)}>
              <option value="merge">Zusammenführen (Mengen addieren)</option>
              <option value="replace">Ersetzen</option>
              <option value="skip">Nicht wiederherstellen</option>
            </select>
          </label>
          <div className="inline">
            <button type="button" className="btn btn--primary" onClick={restore}>Wiederherstellen</button>
            <button type="button" className="btn" onClick={() => setIncoming(null)}>Abbrechen</button>
          </div>
        </div>
      )}
      {message && <p className={`notice ${message.error ? 'notice--error' : ''}`} role="status">{message.text}</p>}
    </div>
  );
}
