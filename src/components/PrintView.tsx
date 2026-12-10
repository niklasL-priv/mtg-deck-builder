import { useEffect, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { createPortal } from 'react-dom';
import { imageUrl } from '../lib/cardUtils';
import type { Deck, Zone } from '../types/deck';

const ZONES: { zone: Zone; label: string }[] = [
  { zone: 'commander', label: 'Commander' }, { zone: 'main', label: 'Main' }, { zone: 'side', label: 'Sideboard' }, { zone: 'maybe', label: 'Maybeboard' },
];

/** Druckansicht: Proxy-Bögen (Originalbilder in Kartengröße 63 × 88 mm, 3 × 3 je A4) oder Textliste. */
export function PrintView({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const [mode, setMode] = useState<'images' | 'list'>('images');
  const [zones, setZones] = useState<Zone[]>(['commander', 'main']);

  const boxRef = useRef<HTMLDivElement>(null);
  useDialogFocus(boxRef);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('is-printview');
    return () => { window.removeEventListener('keydown', onKey); document.body.classList.remove('is-printview'); };
  }, [onClose]);

  const entries = zones.flatMap((z) => deck[z]);
  const copies = entries.flatMap((e) => Array.from({ length: e.qty }, (_, i) => ({ e, key: `${e.card.id}-${i}` })));

  return createPortal(
    <div ref={boxRef} className="printview" role="dialog" aria-modal="true" aria-label="Druckansicht">
      <div className="printview__bar">
        <strong>{deck.name}</strong>
        <label className="inline"><input type="radio" name="pvmode" checked={mode === 'images'} onChange={() => setMode('images')} /> Kartenbilder</label>
        <label className="inline"><input type="radio" name="pvmode" checked={mode === 'list'} onChange={() => setMode('list')} /> Liste</label>
        {ZONES.map(({ zone, label }) => (
          <label key={zone} className="inline">
            <input type="checkbox" checked={zones.includes(zone)} onChange={(e) => setZones((z) => (e.target.checked ? [...z, zone] : z.filter((x) => x !== zone)))} /> {label} ({deck[zone].reduce((n, e) => n + e.qty, 0)})
          </label>
        ))}
        <button type="button" className="btn btn--primary" onClick={() => window.print()} disabled={copies.length === 0}>Drucken</button>
        <button type="button" className="btn" onClick={onClose}>Schließen</button>
      </div>
      {copies.length === 0 ? <p className="muted empty">Keine Karten ausgewählt.</p> : mode === 'images' ? (
        <ul className="printview__sheet">
          {copies.map(({ e, key }) => {
            const url = imageUrl(e.card, 0, 'normal');
            return <li key={key}>{url ? <img src={url} alt={e.card.name} /> : <span className="printview__missing">{e.card.name}</span>}</li>;
          })}
        </ul>
      ) : (
        <ul className="printview__list">{entries.map((e) => <li key={e.card.id}>{e.qty}× {e.card.name} <span className="muted">({e.card.set.toUpperCase()} {e.card.collector_number})</span></li>)}</ul>
      )}
      <p className="printview__note">Nur für den privaten Gebrauch (z. B. Proxys zum Testen). Bilder unverändert von Scryfall. Karteninhalte © Wizards of the Coast.</p>
    </div>,
    document.body,
  );
}
