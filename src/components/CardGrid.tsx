import { memo, type KeyboardEvent } from 'react';
import type { Card } from '../types/scryfall';
import type { Zone } from '../types/deck';
import { displayName } from '../lib/cardUtils';
import { formatEur, unitPrice } from '../lib/price';
import { CardImage } from './CardImage';
import { ContextMenu, useMenuState } from './ContextMenu';
import { Icon } from './Icon';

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
  onRemoveOne: (card: Card) => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

/** Pfeiltasten bewegen den Fokus zwischen Karten (auch zeilenweise), siehe Tastaturkürzel. */
function gridKeys(e: KeyboardEvent<HTMLUListElement>) {
  const cur = (e.target as HTMLElement).closest<HTMLElement>('.tile__image');
  if (!cur || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const tiles = [...e.currentTarget.querySelectorAll<HTMLElement>('.tile__image')];
  const i = tiles.indexOf(cur);
  const r = cur.getBoundingClientRect();
  let next: HTMLElement | undefined;
  if (e.key === 'ArrowLeft') next = tiles[i - 1];
  else if (e.key === 'ArrowRight') next = tiles[i + 1];
  else {
    const down = e.key === 'ArrowDown';
    next = tiles
      .filter((t) => { const b = t.getBoundingClientRect(); return down ? b.top > r.top + 10 : b.top < r.top - 10; })
      .sort((a, b) => {
        const ra = a.getBoundingClientRect(); const rb = b.getBoundingClientRect();
        return (down ? ra.top - rb.top : rb.top - ra.top) || Math.abs(ra.left - r.left) - Math.abs(rb.left - r.left);
      })[0];
  }
  if (next) { e.preventDefault(); next.focus(); next.scrollIntoView({ block: 'nearest' }); }
}

interface TileProps { card: Card; inDeck: number; onOpen: (c: Card) => void; onAdd: (c: Card, z: Zone) => void; onRemoveOne: (c: Card) => void }

const Tile = memo(function Tile({ card, inDeck, onOpen, onAdd, onRemoveOne }: TileProps) {
  const price = unitPrice(card, 'nonfoil');
  const menu = useMenuState();
  return (
    <li className="tile" {...menu.triggers}>
      <div
        className="tile__image" role="button" tabIndex={0}
        aria-label={`${displayName(card)}: Enter zum Main hinzufügen, Leertaste für große Ansicht, Plus und Minus ändern die Anzahl`}
        onClick={() => onOpen(card)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); onAdd(card, 'main'); }
          else if (e.key === ' ') { e.preventDefault(); onOpen(card); }
          else if (e.key === '+' || e.key === '=') { e.preventDefault(); onAdd(card, 'main'); }
          else if (e.key === '-') { e.preventDefault(); onRemoveOne(card); }
        }}
      >
        <CardImage card={card} size="small" sizes="(max-width: 767px) 45vw, 220px" flip={false} />
        {inDeck > 0 && <span className="tile__badge num" title="Im aktuellen Deck">{inDeck}</span>}
      </div>
      <div className="tile__bar">
        <span className="tile__price num">{price ? formatEur(price.value) : <span className="noprice">kein Preis</span>}</span>
        <button type="button" className="tile__add" onClick={() => onAdd(card, 'main')} aria-label={`${displayName(card)} zum Main hinzufügen`} title="Zum Main hinzufügen"><Icon name="plus" /></button>
      </div>
      <span className="sr-only">{displayName(card)}, {card.set.toUpperCase()}</span>
      {menu.at && (
        <ContextMenu at={menu.at} onClose={menu.close} label={`Aktionen für ${displayName(card)}`} items={[
          { label: 'Zum Main', icon: 'plus', onSelect: () => onAdd(card, 'main') },
          { label: 'Zum Sideboard', icon: 'swap', onSelect: () => onAdd(card, 'side') },
          { label: 'Zum Maybeboard', icon: 'bookmark', onSelect: () => onAdd(card, 'maybe') },
          { label: 'Als Commander', icon: 'tag', onSelect: () => onAdd(card, 'commander') },
          'sep',
          { label: 'Details', icon: 'search', onSelect: () => onOpen(card) },
        ]} />
      )}
    </li>
  );
});

export function CardGrid(p: Props) {
  if (p.loading && p.cards.length === 0) {
    return (
      <ul className="grid grid--skeleton" aria-busy="true" aria-label="Suche läuft">
        {Array.from({ length: 12 }, (_, i) => <li key={i} className="tile"><div className="card-image" /></li>)}
      </ul>
    );
  }
  if (p.error && p.cards.length === 0) {
    return (
      <div className="empty-state" role="alert">
        <h3>Etwas ist schiefgelaufen</h3>
        <p>{p.error}</p>
        <button type="button" className="btn" onClick={p.onRetry}>Erneut versuchen</button>
      </div>
    );
  }
  if (!p.searched) {
    return (
      <div className="empty-state">
        <h3>Karten suchen</h3>
        <p>Gib oben einen Namen ein oder nutze Scryfall-Syntax. Mit den Filtern grenzt du die Treffer ein.</p>
      </div>
    );
  }
  if (p.cards.length === 0) {
    return (
      <div className="empty-state">
        <h3>Keine Karten gefunden</h3>
        <p>Lockere die Filter oder prüfe den Suchbegriff.</p>
      </div>
    );
  }

  return (
    <>
      <ul className="grid" onKeyDown={gridKeys} aria-busy={p.loading}>
        {p.cards.map((card) => (
          <Tile key={card.id} card={card} inDeck={p.deckCounts.get(card.id) ?? 0} onOpen={p.onOpen} onAdd={p.onAdd} onRemoveOne={p.onRemoveOne} />
        ))}
      </ul>
      {p.error && <div className="notice notice--error" role="alert">{p.error}</div>}
      {p.hasMore && (
        <div className="loadmore">
          <button type="button" className="btn" onClick={p.onLoadMore} disabled={p.loadingMore}>{p.loadingMore ? 'Lade …' : 'Mehr laden'}</button>
        </div>
      )}
    </>
  );
}
