import { useEffect, useMemo, useState } from 'react';
import { describeError, isAbortError, listSets } from '../api/scryfall';
import {
  COLOR_ORDER, FORMATS, RARITIES, buildQuery,
  type CmcOp, type ColorMode, type Filters as FilterState, type FilterColor, type Rarity,
} from '../lib/queryBuilder';
import type { SetInfo, SortOrder } from '../types/scryfall';

interface Props {
  filters: FilterState;
  onChange: (patch: Partial<FilterState>) => void;
  onReset: () => void;
  /** Automatisch angehängte Bedingungen (nur Anzeige) */
  extras?: string;
}

const COLOR_NAMES: Record<FilterColor, string> = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün', C: 'Farblos' };
const RARITY_NAMES: Record<Rarity, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', mythic: 'Mythic' };
const CMC_OPS: CmcOp[] = ['=', '<=', '>=', '<', '>'];

export function Filters({ filters, onChange, onReset, extras = '' }: Props) {
  const [sets, setSets] = useState<SetInfo[]>([]);
  const [setsState, setSetsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [setsError, setSetsError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setSetsState('loading');
    listSets(ctrl.signal).then(
      (s) => {
        setSets(s.filter((x) => !x.digital).sort((a, b) => (b.released_at ?? '').localeCompare(a.released_at ?? '')));
        setSetsState('ready');
      },
      (e: unknown) => {
        if (isAbortError(e)) return;
        setSetsError(describeError(e));
        setSetsState('error');
      },
    );
    return () => ctrl.abort();
  }, [reloadKey]);

  const query = useMemo(() => buildQuery(filters), [filters]);
  const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <details className="filters" open>
      <summary>Filter</summary>

      <fieldset>
        <legend>Farben</legend>
        <div className="chips">
          {COLOR_ORDER.map((c) => (
            <label key={c} className={`chip chip--${c} ${filters.colors.includes(c) ? 'is-on' : ''}`} title={COLOR_NAMES[c]}>
              <input type="checkbox" checked={filters.colors.includes(c)} onChange={() => onChange({ colors: toggle(filters.colors, c) })} />
              {c}
            </label>
          ))}
        </div>
        <select aria-label="Farbmodus" value={filters.colorMode} onChange={(e) => onChange({ colorMode: e.target.value as ColorMode })}>
          <option value="exact">genau (c=)</option>
          <option value="contains">enthält (c&gt;=)</option>
          <option value="atMost">höchstens (c&lt;=)</option>
        </select>
      </fieldset>

      <div className="filters__grid">
        <label>Kartentyp
          <input value={filters.type} placeholder="z. B. legendary creature" onChange={(e) => onChange({ type: e.target.value })} />
        </label>
        <label>Manakosten (CMC)
          <span className="inline">
            <select aria-label="CMC-Operator" value={filters.cmcOp} onChange={(e) => onChange({ cmcOp: e.target.value as CmcOp })}>
              {CMC_OPS.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            <input type="number" min={0} step={1} inputMode="numeric" value={filters.cmc} onChange={(e) => onChange({ cmc: e.target.value })} />
          </span>
        </label>
        <label>Format-Legalität
          <select value={filters.format} onChange={(e) => onChange({ format: e.target.value })}>
            <option value="">egal</option>
            {FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label>Edition
          <select value={filters.set} onChange={(e) => onChange({ set: e.target.value })} disabled={setsState !== 'ready'}>
            <option value="">{setsState === 'loading' ? 'Lade Editionen …' : 'alle'}</option>
            {sets.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code.toUpperCase()})</option>)}
          </select>
          {setsState === 'error' && (
            <span className="field-error">
              {setsError} <button type="button" className="link" onClick={() => setReloadKey((k) => k + 1)}>Erneut laden</button>
            </span>
          )}
        </label>
        <label>Oracle-Text
          <input value={filters.oracle} placeholder="z. B. draw a card" onChange={(e) => onChange({ oracle: e.target.value })} />
        </label>
        <label>Preis max. (EUR)
          <input type="number" min={0} step="0.1" inputMode="decimal" value={filters.maxEur} onChange={(e) => onChange({ maxEur: e.target.value })} />
        </label>
        <label>Sortierung
          <select value={filters.order} onChange={(e) => onChange({ order: e.target.value as SortOrder })}>
            <option value="name">Name</option>
            <option value="cmc">Manakosten</option>
            <option value="eur">Preis (EUR)</option>
            <option value="released">Erscheinungsdatum</option>
          </select>
        </label>
      </div>

      <fieldset>
        <legend>Seltenheit</legend>
        <div className="chips">
          {RARITIES.map((r) => (
            <label key={r} className={`chip chip--text ${filters.rarities.includes(r) ? 'is-on' : ''}`}>
              <input type="checkbox" checked={filters.rarities.includes(r)} onChange={() => onChange({ rarities: toggle(filters.rarities, r) })} />
              {RARITY_NAMES[r]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="filters__footer">
        <code className="querystring" aria-label="Erzeugter Scryfall-Query">
          {query || '(leer)'}{extras && <span className="auto"> {extras}</span>} <span className="muted">· order={filters.order}</span>
        </code>
        <button type="button" onClick={onReset}>Zurücksetzen</button>
      </div>
    </details>
  );
}
