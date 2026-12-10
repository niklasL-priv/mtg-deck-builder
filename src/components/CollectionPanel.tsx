import { useMemo, useState } from 'react';
import { useCollection } from '../hooks/useCollection';
import { useDecks } from '../hooks/useDecks';
import { buySummary, itemKey, parseCollection, wantsText } from '../lib/collection';
import { playedEntries } from '../lib/deckOps';
import { formatEur } from '../lib/price';

const SHOW_LIMIT = 200;

export default function CollectionPanel() {
  const { items, owned, total, add, importItems, setQty, remove, clear, saveError } = useCollection();
  const { activeDeck } = useDecks();
  const [name, setName] = useState('');
  const [qty, setQtyInput] = useState('1');
  const [set, setSet] = useState('');
  const [cn, setCn] = useState('');
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const buy = useMemo(() => buySummary(playedEntries(activeDeck), owned), [activeDeck, owned]);
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (f ? items.filter((i) => i.name.toLowerCase().includes(f)) : items).slice().sort((a, b) => a.name.localeCompare(b.name));
  }, [items, filter]);

  const doImport = (src: string) => {
    const r = parseCollection(src);
    importItems(r.items);
    setNote(`${r.items.reduce((n, i) => n + i.qty, 0)} Karten importiert${r.skipped.length > 0 ? `, ${r.skipped.length} Zeilen übersprungen` : ''}.`);
    setText('');
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([wantsText(buy.list)], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'wants.txt'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="collection">
      {saveError && <p className="notice notice--error" role="alert">Sammlung konnte nicht gespeichert werden (Speicher voll).</p>}
      <h4>Fehlende Karten für „{activeDeck.name}“</h4>
      {items.length === 0 ? (
        <p className="muted empty">Pflege unten deine Sammlung, dann siehst du hier, was dir noch fehlt.</p>
      ) : buy.list.length === 0 ? (
        <p className="notice">Alles vorhanden. 🎉 (Standardländer werden nicht gezählt.)</p>
      ) : (
        <>
          <p><strong>Noch zu kaufen: {formatEur(buy.cost)}</strong> · {buy.missingCount} Karten{buy.withoutPrice > 0 && <span className="noprice"> · {buy.withoutPrice} ohne Preis</span>}</p>
          <ul className="missing">{buy.list.map((m) => (
            <li key={m.name}>{m.missing}× {m.name} <span className="muted">(hast {m.have} von {m.need})</span> <span className="missing__cost">{m.cost === null ? <span className="noprice">kein Preis</span> : formatEur(m.cost)}</span></li>
          ))}</ul>
          <div className="inline">
            <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(wantsText(buy.list)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setNote('Kopieren nicht möglich.'); } }}>{copied ? 'Kopiert ✓' : 'Wants-Liste kopieren'}</button>
            <button type="button" className="btn" onClick={download}>Als .txt laden</button>
          </div>
          <p className="muted small">Format „Anzahl Name“ pro Zeile – in die Wants-Liste bei Cardmarket einfügbar.</p>
        </>
      )}

      <h4>Sammlung <span className="muted">({items.length} Einträge, {total} Karten)</span></h4>
      <form className="collection__add" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; add({ name: name.trim(), qty: Math.max(1, parseInt(qty, 10) || 1), set: set.trim().toLowerCase() || undefined, collectorNumber: cn.trim() || undefined }); setName(''); setQtyInput('1'); setSet(''); setCn(''); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kartenname" aria-label="Kartenname" required />
        <input type="number" min={1} value={qty} onChange={(e) => setQtyInput(e.target.value)} aria-label="Anzahl" className="narrow" />
        <input value={set} onChange={(e) => setSet(e.target.value)} placeholder="Set" aria-label="Set-Code (optional)" className="narrow" />
        <input value={cn} onChange={(e) => setCn(e.target.value)} placeholder="Nr." aria-label="Sammlernummer (optional)" className="narrow" />
        <button type="submit" className="btn btn--primary">Hinzufügen</button>
      </form>

      <details>
        <summary>Import (Text oder CSV)</summary>
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} aria-label="Sammlung einfügen" placeholder={'4 Lightning Bolt\n1 Sol Ring (C21) 263\n\noder CSV mit Spalten Count, Name, Edition, Collector Number'} />
        <div className="inline">
          <button type="button" className="btn btn--primary" disabled={!text.trim()} onClick={() => doImport(text)}>Importieren</button>
          <label className="filebtn">CSV/Text-Datei …
            <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (f) doImport(await f.text()); e.target.value = ''; }} />
          </label>
        </div>
      </details>
      {note && <p className="notice" role="status">{note}</p>}

      {items.length > 0 && (
        <>
          <div className="inline">
            <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Sammlung filtern …" aria-label="Sammlung filtern" />
            <button type="button" className="btn btn--danger" onClick={() => { if (window.confirm('Gesamte Sammlung löschen?')) clear(); }}>Alles löschen</button>
          </div>
          <ul className="collection__list">
            {shown.slice(0, SHOW_LIMIT).map((i) => {
              const k = itemKey(i);
              return (
                <li key={k}>
                  <span className="collection__qty">
                    <button type="button" className="btn" aria-label={`Weniger ${i.name}`} onClick={() => setQty(k, i.qty - 1)}>−</button>
                    <span>{i.qty}</span>
                    <button type="button" className="btn" aria-label={`Mehr ${i.name}`} onClick={() => setQty(k, i.qty + 1)}>+</button>
                  </span>
                  <span>{i.name}{i.set && <span className="muted small"> {i.set.toUpperCase()}{i.collectorNumber ? ` #${i.collectorNumber}` : ''}</span>}</span>
                  <button type="button" className="btn btn--danger" aria-label={`${i.name} entfernen`} onClick={() => remove(k)}>✕</button>
                </li>
              );
            })}
          </ul>
          {shown.length > SHOW_LIMIT && <p className="muted small">… und {shown.length - SHOW_LIMIT} weitere (Filter nutzen).</p>}
        </>
      )}
      <p className="muted small">Der Abgleich erfolgt über den Kartennamen (jeder Druck zählt); die Sammlung liegt nur in deinem Browser.</p>
    </div>
  );
}
