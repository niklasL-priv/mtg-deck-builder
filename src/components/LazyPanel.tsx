import { Suspense, lazy, useMemo, useState, type ComponentType } from 'react';

interface Props {
  title: string;
  /** Stabile Referenz (Modulebene), damit der Chunk nur einmal geladen wird. */
  loader: () => Promise<{ default: ComponentType }>;
  /** Ohne Aufklappen direkt anzeigen (z. B. in einem Sheet) */
  open?: boolean;
}

/** Aufklappbarer Bereich, dessen Code erst beim ersten Öffnen nachgeladen wird. */
export function LazyPanel({ title, loader, open: forceOpen = false }: Props) {
  const [open, setOpen] = useState(forceOpen);
  const [opened, setOpened] = useState(forceOpen);
  const Comp = useMemo(() => lazy(loader), [loader]);
  const content = (
    <Suspense fallback={<p className="empty-state" role="status"><span className="spinner" aria-hidden /> Lade …</p>}>
      <Comp />
    </Suspense>
  );
  if (forceOpen) return <div className="panel panel--open">{content}</div>;
  return (
    <details className="panel" onToggle={(e) => { const o = e.currentTarget.open; setOpen(o); if (o) setOpened(true); }}>
      <summary>{title}</summary>
      {opened && <div className="panel__body" hidden={!open}>{content}</div>}
    </details>
  );
}
