import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { describeError, isAbortError, listSets } from '../api/scryfall';
import {
  COLOR_ORDER, FORMATS, RARITIES, buildQuery,
  type CmcOp, type ColorMode, type Filters, type FilterColor, type Rarity, type SearchOptions, type DeckContext,
} from '../lib/queryBuilder';
import { FORMAT_RULES } from '../lib/formatRules';
import type { FormatId } from '../types/deck';
import type { SetInfo } from '../types/scryfall';
import { Icon } from './Icon';
import { Popover } from './Popover';

const COLOR_NAMES: Record<FilterColor, string> = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün', C: 'Farblos' };
const RARITY_NAMES: Record<Rarity, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', mythic: 'Mythic' };
const CMC_OPS: CmcOp[] = ['=', '<=', '>=', '<', '>'];
const MODE_LABEL: Record<ColorMode, string> = { exact: 'genau', contains: 'enthält', atMost: 'höchstens' };
const TYPES = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land', 'Planeswalker', 'Legendary'];
const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

interface ChipProps { label: string; summary: string; onClear: () => void; children: ReactNode }

/** Filter-Chip: Klick öffnet ein Popover; aktiv = gefüllt, mit × zum Entfernen. */
function FilterChip({ label, summary, onClear, children }: ChipProps) {
  const active = summary !== '';
  return (
    <Popover label={`Filter ${label}`} trigger={({ toggle: t, aria }) => (
      <span className={`fchip-group ${active ? 'is-on' : ''}`}>
        <button type="button" className="fchip-main" onClick={t} {...aria}>
          {active ? <>{label}: <span className="fchip-sum">{summary}</span></> : <>{label}<Icon name="chevronDown" /></>}
        </button>
        {active && <button type="button" className="fchip-clear" aria-label={`Filter ${label} entfernen`} onClick={onClear}><Icon name="x" /></button>}
      </span>
    )}>
      <h3 className="pop__title">{label}</h3>
      {children}
    </Popover>
  );
}

function EditionPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [sets, setSets] = useState<SetInfo[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState('loading');
    listSets(ctrl.signal).then(
      (s) => { setSets(s.filter((x) => !x.digital).sort((a, b) => (b.released_at ?? '').localeCompare(a.released_at ?? ''))); setState('ready'); },
      (e: unknown) => { if (isAbortError(e)) return; setError(describeError(e)); setState('error'); },
    );
    return () => ctrl.abort();
  }, [reload]);
  return (
    <>
      <select aria-label="Edition" value={value} onChange={(e) => onChange(e.target.value)} disabled={state !== 'ready'}>
        <option value="">{state === 'loading' ? 'Lade Editionen …' : 'Alle Editionen'}</option>
        {sets.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code.toUpperCase()})</option>)}
      </select>
      {state === 'error' && <p className="notice notice--error">{error} <button type="button" className="link" onClick={() => setReload((k) => k + 1)}>Erneut laden</button></p>}
    </>
  );
}

interface Props {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
  extras: string;
  ctx: DeckContext;
  format: FormatId;
  options: SearchOptions;
  onOptions: (o: SearchOptions) => void;
}

/** Chip-Leiste für die Filter. Änderungen wirken sofort (Suche wird entprellt neu gestartet). */
export function FilterBar({ filters, onChange, onReset, extras, ctx, format, options, onOptions }: Props) {
  const query = useMemo(() => buildQuery(filters), [filters]);
  const canFormat = ctx.legalityKey !== undefined;
  const canIdentity = ctx.commanderIdentity !== undefined && ctx.commanderIdentity !== null;
  const anyActive = filters.colors.length > 0 || filters.type || filters.cmc || filters.format || filters.set || filters.oracle || filters.maxEur || filters.rarities.length > 0;

  return (
    <div className="filterbar">
      <div className="filterbar__chips" role="group" aria-label="Filter">
        <FilterChip label="Farbe" summary={filters.colors.length ? `${filters.colors.join('')} · ${MODE_LABEL[filters.colorMode]}` : ''} onClear={() => onChange({ colors: [] })}>
          <div className="manapick" role="group" aria-label="Farben">
            {COLOR_ORDER.map((c) => (
              <button key={c} type="button" className={`manapick__btn mana mana--${c}`} aria-pressed={filters.colors.includes(c)} aria-label={COLOR_NAMES[c]} title={COLOR_NAMES[c]}
                onClick={() => onChange({ colors: toggle(filters.colors, c) })}>{c}</button>
            ))}
          </div>
          <div className="seg seg--full" role="group" aria-label="Farbmodus">
            {(['exact', 'contains', 'atMost'] as ColorMode[]).map((m) => (
              <button key={m} type="button" aria-pressed={filters.colorMode === m} onClick={() => onChange({ colorMode: m })}>{MODE_LABEL[m]}</button>
            ))}
          </div>
        </FilterChip>

        <FilterChip label="Typ" summary={filters.type} onClear={() => onChange({ type: '' })}>
          <input type="text" value={filters.type} placeholder="z. B. legendary creature" aria-label="Kartentyp" onChange={(e) => onChange({ type: e.target.value })} />
          <div className="chipwrap">{TYPES.map((t) => <button key={t} type="button" className={`fchip ${filters.type.toLowerCase() === t.toLowerCase() ? 'fchip--on' : ''}`} onClick={() => onChange({ type: t })}>{t}</button>)}</div>
        </FilterChip>

        <FilterChip label="CMC" summary={filters.cmc !== '' ? `${filters.cmcOp} ${filters.cmc}` : ''} onClear={() => onChange({ cmc: '' })}>
          <div className="seg seg--full" role="group" aria-label="Vergleich">
            {CMC_OPS.map((o) => <button key={o} type="button" aria-pressed={filters.cmcOp === o} onClick={() => onChange({ cmcOp: o })}>{o}</button>)}
          </div>
          <input type="number" min={0} step={1} inputMode="numeric" value={filters.cmc} placeholder="Manawert" aria-label="Manawert" onChange={(e) => onChange({ cmc: e.target.value })} />
        </FilterChip>

        <FilterChip label="Format" summary={filters.format} onClear={() => onChange({ format: '' })}>
          <select aria-label="Format-Legalität" value={filters.format} onChange={(e) => onChange({ format: e.target.value })}>
            <option value="">Egal</option>
            {FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <hr />
          <label className="switch" title={canFormat ? undefined : 'Wähle für das Deck ein Format (nicht Freiform)'}>
            <input type="checkbox" checked={options.restrictFormat && canFormat} disabled={!canFormat} onChange={(e) => onOptions({ ...options, restrictFormat: e.target.checked })} />
            Nur legal in {canFormat ? FORMAT_RULES[format].label : 'Deck-Format'}
          </label>
          <label className="switch" title={canIdentity ? undefined : 'Gilt, sobald im Commander-Deck ein Commander gewählt ist'}>
            <input type="checkbox" checked={options.restrictIdentity && canIdentity} disabled={!canIdentity} onChange={(e) => onOptions({ ...options, restrictIdentity: e.target.checked })} />
            Nur Commander-Farbidentität
          </label>
        </FilterChip>

        <FilterChip label="Seltenheit" summary={filters.rarities.map((r) => RARITY_NAMES[r]).join(', ')} onClear={() => onChange({ rarities: [] })}>
          <div className="chipwrap">
            {RARITIES.map((r) => <button key={r} type="button" className={`fchip ${filters.rarities.includes(r) ? 'fchip--on' : ''}`} aria-pressed={filters.rarities.includes(r)} onClick={() => onChange({ rarities: toggle(filters.rarities, r) })}>{RARITY_NAMES[r]}</button>)}
          </div>
        </FilterChip>

        <FilterChip label="Edition" summary={filters.set ? filters.set.toUpperCase() : ''} onClear={() => onChange({ set: '' })}>
          <EditionPicker value={filters.set} onChange={(set) => onChange({ set })} />
        </FilterChip>

        <FilterChip label="Preis" summary={filters.maxEur ? `≤ ${filters.maxEur} €` : ''} onClear={() => onChange({ maxEur: '' })}>
          <label className="fieldlabel">Maximalpreis (EUR)
            <input type="number" min={0} step="0.1" inputMode="decimal" value={filters.maxEur} onChange={(e) => onChange({ maxEur: e.target.value })} />
          </label>
        </FilterChip>

        <FilterChip label="Text" summary={filters.oracle} onClear={() => onChange({ oracle: '' })}>
          <input type="text" value={filters.oracle} placeholder="Oracle-Text, z. B. draw a card" aria-label="Oracle-Text" onChange={(e) => onChange({ oracle: e.target.value })} />
        </FilterChip>

        {anyActive && <button type="button" className="link filterbar__reset" onClick={onReset}>Alle zurücksetzen</button>}
      </div>
      {(query || extras) && (
        <code className="querystring" aria-label="Erzeugter Scryfall-Query">{query}{extras && <span className="auto"> {extras}</span>}</code>
      )}
    </div>
  );
}
