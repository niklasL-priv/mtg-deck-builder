import { useEffect, useRef, type ReactNode } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Icon } from './Icon';

interface Props { title: string; onClose: () => void; children: ReactNode; size?: 'sm' | 'md' | 'lg'; hideTitle?: boolean; className?: string }

/** Modal (Desktop: zentriert) bzw. Bottom-Sheet (Mobil). Fokusfalle, Esc, Klick auf den Hintergrund schließt. */
export function Sheet({ title, onClose, children, size = 'md', hideTitle = false, className = '' }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal" onClick={onClose}>
      <div ref={ref} className={`modal__box modal__box--${size} ${className}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <span className="pop__grab" aria-hidden="true" />
        <div className="modal__head">
          {hideTitle ? <span /> : <h2>{title}</h2>}
          <button type="button" className="btn btn--icon" onClick={onClose} aria-label="Schließen"><Icon name="x" /></button>
        </div>
        <div className="modal__content">{children}</div>
      </div>
    </div>
  );
}
