import { useEffect } from 'react';
import { useDeckActions } from './useDecks';

/** Strg/Cmd+Z = Rückgängig, Strg+Y bzw. Strg+Shift+Z = Wiederholen (nicht in Eingabefeldern, dort gilt das native Undo). */
export function useUndoShortcuts(): void {
  const { undo, redo } = useDeckActions();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
}
