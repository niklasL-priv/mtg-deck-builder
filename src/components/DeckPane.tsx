import type { GroupMode } from '../lib/deckStats';
import { usePersistentState } from '../hooks/usePersistentState';
import type { ValidationResult } from '../lib/validation';
import { DeckHeader } from './DeckHeader';
import { DeckList, type ListView } from './DeckList';
import { DeckStats } from './DeckStats';
import { LazyPanel } from './LazyPanel';

const loadPriceAnalysis = () => import('./PriceAnalysis');
const loadStats = () => import('./StatsPanel');
const loadHand = () => import('./HandPanel');

const TABS = ['list', 'visual', 'stats'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { list: 'Liste', visual: 'Bilder', stats: 'Statistik' };
const GROUPS = ['type', 'cmc', 'color', 'tag'] as const;
const GROUP_LABEL: Record<GroupMode, string> = { type: 'Typ', cmc: 'Manawert', color: 'Farbe', tag: 'Tag' };
const STYLES = ['rows', 'text'] as const;

/** Rechtes Deckpanel: Kopf (Name, Format, Preis), Segmented Control „Liste | Bilder | Statistik“. */
export function DeckPane({ validation }: { validation: ValidationResult }) {
  const [tab, setTab] = usePersistentState<Tab>('mtg.ui.deckview', 'list', TABS);
  const [grouping, setGrouping] = usePersistentState<GroupMode>('mtg.ui.group', 'type', GROUPS);
  const [style, setStyle] = usePersistentState<(typeof STYLES)[number]>('mtg.ui.liststyle', 'rows', STYLES);
  const view: ListView = tab === 'visual' ? 'visual' : style === 'text' ? 'text' : 'list';

  return (
    <div className="deckpane__inner">
      <DeckHeader />
      <div className="deckpane__tabs">
        <div className="seg seg--full" role="group" aria-label="Ansicht">
          {TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{TAB_LABEL[t]}</button>)}
        </div>
      </div>
      {tab !== 'stats' ? (
        <>
          <div className="deckpane__opts">
            <label className="inline muted small">Gruppieren
              <select value={grouping} onChange={(e) => setGrouping(e.target.value as GroupMode)} aria-label="Gruppieren nach">
                {GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
              </select>
            </label>
            {tab === 'list' && (
              <label className="switch small"><input type="checkbox" checked={style === 'text'} onChange={(e) => setStyle(e.target.checked ? 'text' : 'rows')} /> Nur Text</label>
            )}
          </div>
          <DeckList validation={validation} view={view} grouping={grouping} />
        </>
      ) : (
        <div className="deckpane__stats">
          <DeckStats />
          <div className="disclosures">
            <LazyPanel title="Erweiterte Statistik & Tags" loader={loadStats} />
            <LazyPanel title="Starthand & Wahrscheinlichkeit" loader={loadHand} />
            <LazyPanel title="Preisanalyse & Verlauf" loader={loadPriceAnalysis} />
          </div>
        </div>
      )}
    </div>
  );
}
