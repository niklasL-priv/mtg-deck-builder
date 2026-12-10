import { useDecks } from '../hooks/useDecks';
import { useRefreshCards } from '../hooks/useRefreshCards';
import { FORMAT_ORDER, FORMAT_RULES } from '../lib/formatRules';
import type { ValidationResult } from '../lib/validation';
import type { FormatId } from '../types/deck';

const LIGHT_TEXT = { ok: 'Deck ist gültig', warning: 'Hinweise', error: 'Verstöße' } as const;

export function FormatPanel({ validation }: { validation: ValidationResult }) {
  const { activeDeck, setFormat } = useDecks();
  const { busy, message, refresh, hasCards } = useRefreshCards();
  const { status, violations } = validation;
  const stale = violations.some((v) => v.id === 'unknown-legality');

  return (
    <section className="formatpanel" aria-label="Format und Validierung">
      <div className="formatpanel__head">
        <label>Format
          <select value={activeDeck.format} onChange={(e) => setFormat(e.target.value as FormatId)}>
            {FORMAT_ORDER.map((f) => <option key={f} value={f}>{FORMAT_RULES[f].label}</option>)}
          </select>
        </label>
        <span className={`light light--${status}`} role="status">
          <span className="light__dot" aria-hidden /> {LIGHT_TEXT[status]}
          {violations.length > 0 && ` (${violations.length})`}
        </span>
      </div>
      {violations.length > 0 && (
        <ul className="violations">
          {violations.map((v) => (
            <li key={v.id} className={`violation violation--${v.severity}`}>
              <span aria-label={v.severity === 'error' ? 'Fehler' : 'Hinweis'}>{v.severity === 'error' ? '✕' : '!'}</span> {v.message}
            </li>
          ))}
        </ul>
      )}
      {stale && (
        <button type="button" onClick={refresh} disabled={busy !== null || !hasCards}>
          {busy ? `Lade … ${busy.done}/${busy.total}` : 'Kartendaten nachladen'}
        </button>
      )}
      {message && <p className={`notice ${message.error ? 'notice--error' : ''}`} role="status">{message.text}</p>}
    </section>
  );
}
