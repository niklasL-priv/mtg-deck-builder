import { useDialogFocus } from '../hooks/useDialogFocus';
import { useEffect, useRef } from 'react';
import type { Card } from '../types/scryfall';
import type { Zone } from '../types/deck';
import { displayName } from '../lib/cardUtils';
import { formatEur, unitPrice } from '../lib/price';
import { CardImage } from './CardImage';

interface Props {
  card: Card;
  onClose: () => void;
  onAdd: (card: Card, zone: Zone) => void;
}

export function CardModal({ card, onClose, onAdd }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  useDialogFocus(boxRef);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const eur = unitPrice(card, 'nonfoil');
  const foil = unitPrice(card, 'foil');
  const cm = card.purchase_uris?.cardmarket;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={card.name} onClick={onClose}>
      <div ref={boxRef} className="modal__box" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal__close" onClick={onClose} aria-label="Schließen">✕</button>
        <CardImage card={card} size="large" lazy={false} className="modal__image" />
        <div className="modal__info">
          <h2>{displayName(card)}</h2>{displayName(card) !== card.name && <p className="muted small">{card.name}</p>}
          <p className="muted">{card.type_line}</p>
          <p className="muted">{card.set_name} ({card.set.toUpperCase()}) #{card.collector_number} · {card.rarity}</p>
          <dl className="prices">
            <dt>Preis</dt><dd>{eur ? formatEur(eur.value) : <span className="noprice">kein Preis</span>}</dd>
            <dt>Foil</dt><dd>{card.prices.eur_foil ? formatEur(foil?.value ?? null) : '–'}</dd>
          </dl>
          <div className="modal__actions">
            <button type="button" className="primary" onClick={() => onAdd(card, 'main')}>+ Main</button>
            <button type="button" onClick={() => onAdd(card, 'side')}>+ Sideboard</button>
            <button type="button" onClick={() => onAdd(card, 'maybe')}>+ Maybe</button>
            <button type="button" onClick={() => onAdd(card, 'commander')}>+ Commander</button>
          </div>
          {cm && <a href={cm} target="_blank" rel="noopener noreferrer">Auf Cardmarket ansehen ↗</a>}
        </div>
      </div>
    </div>
  );
}
