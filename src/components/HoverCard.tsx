import { useState, type ReactNode } from 'react';
import type { Card } from '../types/scryfall';
import { CardImage } from './CardImage';

const W = 250;
const H = 350;

/** Zeigt beim Hover/Fokus eine große Kartenvorschau (fixiert, bleibt im Viewport). */
export function HoverCard({ card, children, className = '' }: { card: Card; children: ReactNode; className?: string }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    let x = r.left - W - 8;
    if (x < 8) x = Math.min(r.right + 8, window.innerWidth - W - 8);
    const y = Math.max(8, Math.min(r.top - 20, window.innerHeight - H - 8));
    setPos({ x, y });
  };

  return (
    <span
      className={`hovercard-anchor ${className}`}
      onMouseEnter={(e) => show(e.currentTarget)}
      onMouseLeave={() => setPos(null)}
      onFocus={(e) => show(e.currentTarget)}
      onBlur={() => setPos(null)}
    >
      {children}
      {pos && (
        <span className="hovercard" style={{ left: pos.x, top: pos.y, width: W }} aria-hidden>
          <CardImage card={card} size="normal" lazy={false} flip={false} />
        </span>
      )}
    </span>
  );
}
