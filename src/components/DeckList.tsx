import { useState } from 'react';
import { useCheapest } from '../hooks/useCheapest';
import { useDecks } from '../hooks/useDecks';
import { manaCost } from '../lib/cardUtils';
import { countCards, groupEntries } from '../lib/deckStats';
import { formatEur, lineTotal, unitPrice } from '../lib/price';
import type { DeckEntry, Zone } from '../types/deck';
import { CardImage } from './CardImage';

const ZONE_LABEL: Record<Zone, string> = { main: 'Main Deck', side: 'Sideboard', commander: 'Commander' };

const plainMana = (cost: string) => cost.replace(/\{([^}]+)\}/g, '$1 ').trim();

interface RowProps {
  zone: Zone;
  entry: DeckEntry;
  busy: boolean;
  onCheapest: (zone: Zone, entry: DeckEntry) => void;
}

function DeckRow({ zone, entry, busy, onCheapest }: RowProps) {
  const { setQty, removeCard, toggleFoil, moveCard } = useDecks();
  const { card } = entry;
  const price = unitPrice(card, entry.foil);
  const total = lineTotal(entry);
  const cm = card.purchase_uris?.cardmarket;

  return (
    <li className="row">
      <span className="row__qty">
        <button type="button" onClick={() => setQty(zone, card.id, entry.qty - 1)} aria-label={`Eine Kopie ${card.name} entfernen`}>−</button>
        <span aria-label="Anzahl">{entry.qty}</span>
        <button type="button" onClick={() => setQty(zone, card.id, entry.qty + 1)} aria-label={`Eine Kopie ${card.name} hinzufügen`}>+</button>
      </span>
      <span className="row__name">
        <span className="row__title" tabIndex={0}>
          {card.name}
          <span className="row__preview" aria-hidden><CardImage card={card} size="normal" /></span>
        </span>
        <small className="muted">{card.set.toUpperCase()} #{card.collector_number} · {plainMana(manaCost(card))}</small>
      </span>
      <label className="row__foil" title="Foil-Preis verwenden">
        <input type="checkbox" checked={entry.foil} onChange={() => toggleFoil(zone, card.id)} /> Foil
      </label>
      <span className="row__price" title={price?.source === 'eur_foil' ? 'Foil-Preis' : undefined}>
        {price ? formatEur(price.value) : <span className="noprice">kein Preis</span>}
        {price?.source === 'eur_foil' && !entry.foil && <sup title="Nur Foil-Preis verfügbar">F</sup>}
      </span>
      <span className="row__total">{formatEur(total)}</span>
      <span className="row__actions">
        {zone !== 'main' && <button type="button" title="Ins Main Deck" onClick={() => moveCard(zone, 'main', card.id)}>→ Main</button>}
        {zone !== 'side' && <button type="button" title="Ins Sideboard" onClick={() => moveCard(zone, 'side', card.id)}>→ Side</button>}
        {zone !== 'commander' && <button type="button" title="Als Commander" onClick={() => moveCard(zone, 'commander', card.id)}>★</button>}
        <button type="button" title="Günstigste Version" disabled={busy} onClick={() => onCheapest(zone, entry)}>€↓</button>
        {cm && <a href={cm} target="_blank" rel="noopener noreferrer" title="Cardmarket" aria-label={`${card.name} bei Cardmarket`}>↗</a>}
        <button type="button" className="danger" title="Entfernen" aria-label={`${card.name} entfernen`} onClick={() => removeCard(zone, card.id)}>✕</button>
      </span>
    </li>
  );
}

export function DeckList() {
  const { activeDeck } = useDecks();
  const { forEntry } = useCheapest();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  const cheapest = async (zone: Zone, entry: DeckEntry) => {
    setBusyId(entry.card.id);
    setNotice({ text: `Suche Drucke von ${entry.card.name} …`, error: false });
    try {
      const r = await forEntry(zone, entry);
      if (r.kind === 'replaced') setNotice({ text: `${entry.card.name}: auf ${r.to.set_name} (${r.to.set.toUpperCase()}) umgestellt${r.saving > 0 ? `, spart ${formatEur(r.saving)}` : ''}.`, error: false });
      else if (r.kind === 'already') setNotice({ text: `${entry.card.name}: bereits die günstigste Version.`, error: false });
      else if (r.kind === 'noPrice') setNotice({ text: `${entry.card.name}: kein Druck mit Preis gefunden.`, error: true });
      else setNotice({ text: r.message, error: true });
    } finally {
      setBusyId(null);
    }
  };

  const zones: Zone[] = activeDeck.commander.length > 0 ? ['commander', 'main', 'side'] : ['main', 'side'];

  return (
    <section className="decklist" aria-label="Deckliste">
      {notice && <p className={`notice ${notice.error ? 'notice--error' : ''}`} role="status">{notice.text}</p>}
      {zones.map((zone) => {
        const entries = activeDeck[zone];
        return (
          <div key={zone} className="zone">
            <h3>{ZONE_LABEL[zone]} <span className="muted">({countCards(entries)})</span></h3>
            {entries.length === 0 ? (
              <p className="muted empty">
                {zone === 'main' ? 'Noch keine Karten. Füge Karten über die Suche hinzu oder importiere eine Liste.' : 'Leer.'}
              </p>
            ) : (
              groupEntries(entries).map((g) => (
                <div key={g.group} className="group">
                  <h4>{g.label} <span className="muted">({g.count})</span></h4>
                  <ul>
                    {g.entries.map((e) => (
                      <DeckRow key={e.card.id} zone={zone} entry={e} busy={busyId !== null} onCheapest={cheapest} />
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        );
      })}
    </section>
  );
}
