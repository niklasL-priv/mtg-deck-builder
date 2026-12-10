import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

interface ToastItem { id: number; text: string; action?: { label: string; run: () => void }; kind: 'info' | 'error' }
interface ToastApi { show: (text: string, opts?: { action?: ToastItem['action']; kind?: ToastItem['kind']; ms?: number }) => void }

const Ctx = createContext<ToastApi>({ show: () => undefined });
export const useToast = () => useContext(Ctx);

/** Kurze Hinweise unten mittig; Löschaktionen bieten „Rückgängig“ an. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const show = useCallback<ToastApi['show']>((text, opts) => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-2), { id, text, action: opts?.action, kind: opts?.kind ?? 'info' }]);
    setTimeout(() => dismiss(id), opts?.ms ?? (opts?.action ? 6000 : 3500));
  }, [dismiss]);
  const api = useMemo(() => ({ show }), [show]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'error' ? 'toast--error' : ''} material`}>
            <span>{t.text}</span>
            {t.action && <button type="button" className="toast__action" onClick={() => { t.action?.run(); dismiss(t.id); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
