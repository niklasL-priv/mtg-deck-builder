import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';

export type MenuItem = { label: string; icon?: IconName; onSelect: () => void; danger?: boolean; disabled?: boolean; checked?: boolean } | 'sep';

/** Position des Menüs + Handler für Rechtsklick und langes Drücken (Touch). */
export function useMenuState() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  const triggers = {
    onContextMenu: (e: ReactMouseEvent) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY }); },
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const { clientX: x, clientY: y } = e;
      timer.current = window.setTimeout(() => setAt({ x, y }), 500);
    },
    onPointerUp: cancel, onPointerMove: cancel, onPointerCancel: cancel,
  };
  return { at, open: (x: number, y: number) => setAt({ x, y }), close: () => setAt(null), triggers };
}

export function ContextMenu({ at, items, onClose, label }: { at: { x: number; y: number }; items: MenuItem[]; onClose: () => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(at);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ x: Math.max(8, Math.min(at.x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(at.y, window.innerHeight - r.height - 8)) });
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    el.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    const onDown = (e: PointerEvent) => { if (!el.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => {
      const btns = [...el.querySelectorAll<HTMLElement>('button:not(:disabled)')];
      const i = btns.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); onClose(); }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true); if (prev && document.contains(prev)) prev.focus(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const body: ReactNode = items.map((it, i) => it === 'sep'
    ? <hr key={i} role="separator" />
    : (
      <button key={i} type="button" role="menuitem" disabled={it.disabled} className={`menu__item ${it.danger ? 'menu__item--danger' : ''}`}
        onClick={() => { onClose(); it.onSelect(); }}>
        {it.icon ? <Icon name={it.icon} /> : <span className="menu__noicon" />}
        <span>{it.label}</span>
        {it.checked && <Icon name="check" className="menu__check" />}
      </button>
    ));
  return createPortal(
    <div ref={ref} className="menu material" role="menu" aria-label={label} style={{ left: pos.x, top: pos.y }}>{body}</div>,
    document.body,
  );
}
