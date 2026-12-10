import { useRefreshCards } from '../hooks/useRefreshCards';
import type { ValidationResult } from '../lib/validation';
import { Popover } from './Popover';

const TEXT = { ok: 'Gültig', warning: 'Hinweise', error: 'Verstöße' } as const;
const DOT = { ok: 'ok', warning: 'warn', error: 'err' } as const;

/** Validierungsstatus als Pille in der Toolbar; das Popover listet die Verstöße. */
export function ValidationStatus({ validation }: { validation: ValidationResult }) {
  const { busy, refresh, hasCards } = useRefreshCards();
  const { status, violations } = validation;
  const stale = violations.some((v) => v.id === 'unknown-legality');
  const label = `${TEXT[status]}${violations.length > 0 ? ` (${violations.length})` : ''}`;
  return (
    <Popover label="Deck-Validierung" align="start"
      trigger={({ toggle, aria }) => (
        <button type="button" className={`pill pill--btn pill--${status === 'ok' ? 'ok' : status === 'warning' ? 'warn' : 'err'}`} onClick={toggle} {...aria}>
          <span className={`dot dot--${DOT[status]}`} aria-hidden /> {label}
        </button>
      )}>
      <h3 className="pop__title">{status === 'ok' ? 'Das Deck ist gültig' : 'Hinweise zum Deck'}</h3>
      {violations.length === 0 ? <p className="muted small">Keine Verstöße gegen die Formatregeln.</p> : (
        <ul className="violations">
          {violations.map((v) => (
            <li key={v.id}><span className={`dot dot--${v.severity === 'error' ? 'err' : 'warn'}`} aria-label={v.severity === 'error' ? 'Fehler' : 'Hinweis'} /> {v.message}</li>
          ))}
        </ul>
      )}
      {stale && (
        <button type="button" className="btn btn--block" onClick={refresh} disabled={busy !== null || !hasCards}>
          {busy ? `Lade … ${busy.done}/${busy.total}` : 'Kartendaten nachladen'}
        </button>
      )}
    </Popover>
  );
}
