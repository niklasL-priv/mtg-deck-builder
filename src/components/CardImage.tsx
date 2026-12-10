import { useState } from 'react';
import { faceImages, imageUrl, isDoubleFaced } from '../lib/cardUtils';
import type { Card } from '../types/scryfall';

interface Props {
  card: Card;
  size?: 'small' | 'normal' | 'large';
  /** Lazy Loading (Standard). Für Modal ausschalten. */
  lazy?: boolean;
  className?: string;
  /** Umdrehen-Button für Doppelseiter anzeigen (Standard: ja) */
  flip?: boolean;
}

/** Kartenbild im Originalformat (nie beschnitten/verzerrt), mit Umdrehen-Button für Doppelseiter. */
export function CardImage({ card, size = 'normal', lazy = true, className = '', flip = true }: Props) {
  const [face, setFace] = useState(0);
  const faces = faceImages(card).length;
  const url = imageUrl(card, face, size);
  const flippable = flip && isDoubleFaced(card);
  const faceName = card.card_faces?.[face]?.name ?? card.name;

  return (
    <div className={`card-image ${className}`}>
      {url ? (
        <img src={url} alt={faceName} loading={lazy ? 'lazy' : 'eager'} decoding="async" width={488} height={680} />
      ) : (
        <div className="card-image__missing">{card.name}<small>Kein Bild verfügbar</small></div>
      )}
      {flippable && (
        <button
          type="button"
          className="card-image__flip"
          title="Karte umdrehen"
          aria-label={`Karte umdrehen (Seite ${face + 1} von ${faces})`}
          onClick={(e) => {
            e.stopPropagation();
            setFace((f) => (f + 1) % faces);
          }}
        >
          ⟲
        </button>
      )}
    </div>
  );
}
