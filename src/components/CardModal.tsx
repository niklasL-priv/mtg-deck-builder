import { useEffect, useState } from 'react';
import { getPrints, isAbortError } from '../api/scryfall';
import type { Card } from '../types/scryfall';
import type { Zone } from '../types/deck';
import { displayName } from '../lib/cardUtils';
import { formatEur, unitPrice } from '../lib/price';
import { CardImage } from './CardImage';
import { Icon } from './Icon';
import { ManaCost } from './ManaCost';
import { Sheet } from './Sheet';

interface Props {
  card: Card;
  onClose: () => void;
  onAdd: (card: Card, zone: Zone) => void;
}

const LEGAL_FORMATS = ['standard', 'pioneer', 'modern', 'legacy', 'vintage', 'commander', 'pauper'] as const;
const LEGAL_CLASS: Record<string, string> = { legal: 'pill--ok', banned: 'pill--err', restricted: 'pill--warn' };
const LEGAL_LABEL: Record<string, string> = { legal: 'legal', banned: 'gebannt', restricted: 'restricted', not_legal: 'nicht legal' };

function oracle(card: Card): string {
  if (card.oracle_text) return card.oracle_text;
  return (card.card_faces ?? []).map((f) => f.oracle_text).filter(Boolean).join('\n—\n');
}

/** Kartendetail: großes Bild links; Name, Kosten, Typ, Text, Legalitäten, Druckauswahl und Preise rechts (mobil als Sheet). */
export function CardModal({ card: initial, onClose, onAdd }: Props) {
  const [card, setCard] = useState(initial);
  const [prints, setPrints] = useState<Card[]>([]);

  useEffect(() => {
    const ctrl = new AbortController();
    getPrints(initial.name, ctrl.signal, 2).then(setPrints, (e: unknown) => { if (!isAbortError(e)) setPrints([]); });
    return () => ctrl.abort();
  }, [initial.name]);

  const eur = unitPrice(card, 'nonfoil');
  const foil = unitPrice(card, 'foil');
  const cm = card.purchase_uris?.cardmarket;
  const name = displayName(card);

  return (
    <Sheet title={name} onClose={onClose} size="lg" hideTitle className="detail">
      <div className="detail__grid">
        <CardImage card={card} size="large" lazy={false} className="detail__image" />
        <div className="detail__info">
          <div>
            <h2 className="detail__name">{name}</h2>
            {name !== card.name && <p className="muted small">{card.name}</p>}
            <p className="detail__line"><ManaCost cost={card.mana_cost ?? ''} /> <span className="muted">{card.type_line}</span></p>
          </div>
          {oracle(card) && <p className="detail__oracle">{oracle(card)}</p>}

          <div className="pills" aria-label="Legalitäten">
            {LEGAL_FORMATS.map((f) => {
              const st = card.legalities?.[f];
              return st ? <span key={f} className={`pill ${LEGAL_CLASS[st] ?? ''}`} title={`${f}: ${LEGAL_LABEL[st] ?? st}`}>{f} · {LEGAL_LABEL[st] ?? st}</span> : null;
            })}
          </div>

          {prints.length > 1 && (
            <section aria-label="Druck wählen">
              <h3 className="detail__h">Drucke <span className="muted">({prints.length})</span></h3>
              <ul className="printstrip">
                {prints.map((p) => {
                  const pr = unitPrice(p, 'nonfoil');
                  return (
                    <li key={p.id}>
                      <button type="button" className={`printchip ${p.id === card.id ? 'is-current' : ''}`} aria-pressed={p.id === card.id} onClick={() => setCard(p)} title={`${p.set_name} #${p.collector_number}`}>
                        <span className="printchip__set">{p.set.toUpperCase()}</span>
                        <span className="printchip__price num">{pr ? formatEur(pr.value) : '–'}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <p className="muted small">{card.set_name} ({card.set.toUpperCase()}) #{card.collector_number} · {card.rarity}</p>
          <dl className="prices">
            <dt>Preis</dt><dd className="num">{eur ? formatEur(eur.value) : <span className="noprice">kein Preis</span>}</dd>
            <dt>Foil</dt><dd className="num">{card.prices.eur_foil ? formatEur(foil?.value ?? null) : '–'}</dd>
          </dl>

          <div className="detail__actions">
            <button type="button" className="btn btn--primary" onClick={() => onAdd(card, 'main')}><Icon name="plus" /> Main</button>
            <button type="button" className="btn" onClick={() => onAdd(card, 'side')}><Icon name="plus" /> Side</button>
            <button type="button" className="btn btn--plain" onClick={() => onAdd(card, 'maybe')}>Maybe</button>
            <button type="button" className="btn btn--plain" onClick={() => onAdd(card, 'commander')}>Commander</button>
            {cm && <a className="btn btn--plain" href={cm} target="_blank" rel="noopener noreferrer">Cardmarket <Icon name="external" /></a>}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
