import type { Card } from '../types/scryfall';
import type { Zone } from '../types/deck';
import { formatEur, unitPrice } from '../lib/price';
import { CardImage } from './CardImage';

interface Props {
  cards: Card[];
  total: number;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  searched: boolean;
  deckCounts: Map<string, number>;
  onOpen: (card: Card) => void;
  onAdd: (card: Card, zone: Zone) => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

export function CardGrid(p: Props) {
  if (p.loading) {
    return (
      <div className="state" role="status">
        <span className="spinner" aria-hidden /> Suche läuft …
      </div>
    );
  }
  if (p.error && p.cards.length === 0) {
    return (
      <div className="state state--error" role="alert">
        <p>{p.error}</p>
        <button type="button" onClick={p.onRetry}>Erneut versuchen</button>
      </div>
    );
  }
  if (!p.searched) {
    return (
      <div className="state">
        <p><strong>Karten suchen</strong></p>
        <p className="muted">Gib einen Namen ein, nutze Scryfall-Syntax oder setze Filter – dann „Suchen“.</p>
      </div>
    );
  }
  if (p.cards.length === 0) {
    return (
      <div className="state">
        <p><strong>Keine Karten gefunden.</strong></p>
        <p className="muted">Lockere die Filter oder prüfe den Suchbegriff.</p>
      </div>
    );
  }

  return (
    <>
      <p className="muted results-count" aria-live="polite">{p.cards.length} von {p.total} Karten</p>
      <ul className="grid">
        {p.cards.map((card) => {
          const price = unitPrice(card, 'nonfoil');
          const inDeck = p.deckCounts.get(card.id) ?? 0;
          return (
            <li key={card.id} className="tile">
              <div
                className="tile__image"
                role="button"
                tabIndex={0}
                aria-label={`${card.name} groß anzeigen`}
                onClick={() => p.onOpen(card)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onOpen(card); } }}
              >
                <CardImage card={card} size="normal" />
                {inDeck > 0 && <span className="tile__badge" title="Im aktuellen Deck">×{inDeck}</span>}
              </div>
              <div className="tile__meta">
                <span className="tile__name" title={card.name}>{card.name}</span>
                <span className="muted tile__sub">
                  {card.set.toUpperCase()} · {price ? formatEur(price.value) : <span className="noprice">kein Preis</span>}
                </span>
              </div>
              <div className="tile__actions">
                <button type="button" onClick={() => p.onAdd(card, 'main')} title="Zum Main-Deck hinzufügen">+ Main</button>
                <button type="button" onClick={() => p.onAdd(card, 'side')} title="Zum Sideboard hinzufügen">+ Side</button>
              </div>
            </li>
          );
        })}
      </ul>
      {p.error && <div className="state state--error" role="alert">{p.error}</div>}
      {p.hasMore && (
        <div className="loadmore">
          <button type="button" onClick={p.onLoadMore} disabled={p.loadingMore}>
            {p.loadingMore ? 'Lade …' : 'Mehr laden'}
          </button>
        </div>
      )}
    </>
  );
}
