import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { storageGet, storageSet } from '../lib/storage';

/** Per Ziehen (oder Pfeiltasten) anpassbare Breite, in localStorage gespeichert. `dir` -1: Griff liegt links vom Bereich. */
export function useResizable(key: string, initial: number, min: number, max: number, dir: 1 | -1 = 1) {
  const [width, setWidth] = useState(() => {
    const v = Number(storageGet(key));
    return Number.isFinite(v) && v >= min && v <= max ? v : initial;
  });
  const start = useRef<{ x: number; w: number } | null>(null);
  const clamp = (w: number) => Math.min(max, Math.max(min, Math.round(w)));
  const commit = useCallback((w: number) => { setWidth(w); storageSet(key, String(w)); }, [key]);

  const handleProps = {
    role: 'separator' as const,
    'aria-orientation': 'vertical' as const,
    'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': width,
    'aria-label': 'Breite anpassen',
    tabIndex: 0,
    onPointerDown: (e: PointerEvent<HTMLElement>) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, w: width }; },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (start.current) setWidth(clamp(start.current.w + dir * (e.clientX - start.current.x))); },
    onPointerUp: () => { if (start.current) { start.current = null; storageSet(key, String(width)); } },
    onDoubleClick: () => commit(initial),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); commit(clamp(width - dir * 16)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); commit(clamp(width + dir * 16)); }
    },
  };
  return { width, handleProps };
}
