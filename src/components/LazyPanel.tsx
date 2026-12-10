import { Suspense, lazy, useMemo, useState, type ComponentType } from 'react';

interface Props {
  title: string;
  /** Stabile Referenz (Modulebene), damit der Chunk nur einmal geladen wird. */
  loader: () => Promise<{ default: ComponentType }>;
}

/** Aufklappbarer Bereich, dessen Code erst beim ersten Öffnen nachgeladen wird. */
export function LazyPanel({ title, loader }: Props) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const Comp = useMemo(() => lazy(loader), [loader]);
  return (
    <details className="panel" onToggle={(e) => { const o = e.currentTarget.open; setOpen(o); if (o) setOpened(true); }}>
      <summary>{title}</summary>
      {opened && (
        <div hidden={!open}>
          <Suspense fallback={<p className="state" role="status"><span className="spinner" aria-hidden /> Lade …</p>}>
            <Comp />
          </Suspense>
        </div>
      )}
    </details>
  );
}
