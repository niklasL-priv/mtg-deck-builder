import { useDecks } from '../hooks/useDecks';
import { countCards } from '../lib/deckStats';
import { combineSums, formatEur, sumEntries } from '../lib/price';
import { Icon, type IconName } from './Icon';
import { Legal } from './Legal';

export type MobileTab = 'search' | 'deck' | 'decks' | 'more';
const TABS: { id: MobileTab; label: string; icon: IconName }[] = [
  { id: 'search', label: 'Suche', icon: 'search' },
  { id: 'deck', label: 'Deck', icon: 'list' },
  { id: 'decks', label: 'Decks', icon: 'layers' },
  { id: 'more', label: 'Mehr', icon: 'more' },
];

/** Schmale Summenleiste über der Tab-Bar: Deckname, Kartenanzahl, Gesamtpreis. */
export function SummaryBar({ onOpen }: { onOpen: () => void }) {
  const { activeDeck } = useDecks();
  const all = [...activeDeck.commander, ...activeDeck.main, ...activeDeck.side];
  const sum = combineSums(sumEntries(activeDeck.commander), sumEntries(activeDeck.main), sumEntries(activeDeck.side));
  return (
    <button type="button" className="summarybar material" onClick={onOpen} aria-label={`${activeDeck.name}: ${countCards(all)} Karten, ${formatEur(sum.total)}. Deck öffnen`}>
      <span className="summarybar__name">{activeDeck.name}</span>
      <span className="muted num">{countCards(all)} Karten</span>
      <strong className="num">{formatEur(sum.total)}</strong>
    </button>
  );
}

export function TabBar({ tab, onTab }: { tab: MobileTab; onTab: (t: MobileTab) => void }) {
  return (
    <nav className="tabbar material" aria-label="Hauptnavigation">
      {TABS.map((t) => (
        <button key={t.id} type="button" className="tabbar__item" aria-current={tab === t.id ? 'page' : undefined} onClick={() => onTab(t.id)}>
          <Icon name={t.icon} /><span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

interface MoreProps { onImport: () => void; onExport: () => void; onShare: () => void; onCollection: () => void; onSettings: () => void }

export function MorePane({ onImport, onExport, onShare, onCollection, onSettings }: MoreProps) {
  const rows: { label: string; icon: IconName; run: () => void }[] = [
    { label: 'Deck importieren', icon: 'upload', run: onImport },
    { label: 'Deck exportieren', icon: 'download', run: onExport },
    { label: 'Link teilen', icon: 'link', run: onShare },
    { label: 'Sammlung', icon: 'library', run: onCollection },
    { label: 'Einstellungen', icon: 'sliders', run: onSettings },
  ];
  return (
    <div className="morepane">
      <h2 className="morepane__title">Mehr</h2>
      <ul className="grouped">
        {rows.map((r) => (
          <li key={r.label}><button type="button" className="grouped__row" onClick={r.run}><Icon name={r.icon} /><span>{r.label}</span><Icon name="chevronRight" className="grouped__chev" /></button></li>
        ))}
      </ul>
      <Legal />
    </div>
  );
}
