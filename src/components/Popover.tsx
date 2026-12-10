import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface TriggerArgs { open: boolean; toggle: () => void; aria: { 'aria-haspopup': 'dialog'; 'aria-expanded': boolean; 'aria-controls': string | undefined } }
interface Props {
  trigger: (a: TriggerArgs) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  label: string;
  align?: 'start' | 'end';
  className?: string;
}

interface BodyProps { label: string; id: string; onClose: () => void; align: 'start' | 'end'; className: string; anchor: HTMLElement; children: ReactNode }

function Body({ label, id, onClose, align, className, anchor, children }: BodyProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useDialogFocus(ref);

  // Am Auslöser ausrichten (fixiert, im Viewport gehalten). Im Portal, damit weder overflow noch backdrop-filter der Eltern stören.
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const w = ref.current?.offsetWidth ?? 280;
      const h = ref.current?.offsetHeight ?? 200;
      const left = align === 'end' ? a.right - w : a.left;
      const top = a.bottom + 8 + h > window.innerHeight && a.top - 8 - h > 0 ? a.top - 8 - h : a.bottom + 8;
      setPos({ left: Math.max(8, Math.min(left, window.innerWidth - w - 8)), top });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor, align]);

  return createPortal(
    <>
      <div className="pop__scrim" onClick={onClose} />
      <div ref={ref} id={id} role="dialog" aria-label={label} className={`pop__body ${className}`} style={pos ?? { visibility: 'hidden' }} data-pop-body>
        <span className="pop__grab" aria-hidden="true" />
        {children}
      </div>
    </>,
    document.body,
  );
}

/** Schwebendes Popover (Desktop) bzw. Bottom-Sheet (Mobil). Esc und Klick außerhalb schließen; Fokus wird gehalten und zurückgegeben. */
export function Popover({ trigger, children, label, align = 'start', className = '' }: Props) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const id = useId();
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (wrap.current?.contains(t) || (t instanceof Element && t.closest('[data-pop-body]'))) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <span className="pop" ref={wrap}>
      {trigger({ open, toggle: () => setOpen((o) => !o), aria: { 'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? id : undefined } })}
      {open && wrap.current && <Body label={label} id={id} onClose={close} align={align} className={className} anchor={wrap.current}>{typeof children === 'function' ? children(close) : children}</Body>}
    </span>
  );
}
