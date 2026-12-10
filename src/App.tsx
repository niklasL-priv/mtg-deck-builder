import { useCallback, useMemo, useState } from 'react';
import { CardGrid } from './components/CardGrid';
import { CardModal } from './components/CardModal';
import { DeckList } from './components/DeckList';
import { DeckManager } from './components/DeckManager';
import { DeckStats } from './components/DeckStats';
import { Filters } from './components/Filters';
import { LazyPanel } from './components/LazyPanel';
import { ImportExport } from './components/ImportExport';
import { FormatPanel } from './components/FormatPanel';
import { PriceSummary } from './components/PriceSummary';
import { SearchBar } from './components/SearchBar';
import { useCardSearch } from './hooks/useCardSearch';
import { useDecks } from './hooks/useDecks';
import { countCards } from './lib/deckStats';
import { validateDeck } from './lib/validation';
import { buildSearch, emptyFilters, type Filters as FilterState } from './lib/queryBuilder';
import type { Zone } from './types/deck';
import type { Card } from './types/scryfall';

const loadPriceAnalysis = () => import('./components/PriceAnalysis');
const loadStats = () => import('./components/StatsPanel');
const loadHand = () => import('./components/HandPanel');
const loadCollection = () => import('./components/CollectionPanel');

export function App() {
  const { activeDeck, addCard, saveError } = useDecks();
  const { state: search, search: runSearch, loadMore, retry, reset } = useCardSearch();
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [selected, setSelected] = useState<Card | null>(null);
  const [tab, setTab] = useState<'search' | 'deck'>('search');
  const [emptyHint, setEmptyHint] = useState(false);

  const run = useCallback((f: FilterState) => {
    const built = buildSearch(f);
    if (!built.q) {
      reset();
      setEmptyHint(true);
      return;
    }
    setEmptyHint(false);
    runSearch(built);
  }, [reset, runSearch]);

  const patchFilters = (patch: Partial<FilterState>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    // Sortierung wirkt sofort auf bestehende Ergebnisse
    if ('order' in patch && search.searched) run(next);
  };

  const deckCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of [...activeDeck.main, ...activeDeck.side, ...activeDeck.commander]) {
      m.set(e.card.id, (m.get(e.card.id) ?? 0) + e.qty);
    }
    return m;
  }, [activeDeck]);

  const validation = useMemo(() => validateDeck(activeDeck), [activeDeck]);
  const add = (card: Card, zone: Zone) => addCard(zone, card);
  const deckSize = countCards(activeDeck.main) + countCards(activeDeck.side) + countCards(activeDeck.commander);

  return (
    <div className="app" data-tab={tab}>
      <header className="header">
        <h1>MTG Deckbuilder</h1>
        <nav className="tabs" role="tablist" aria-label="Ansicht">
          <button type="button" role="tab" aria-selected={tab === 'search'} onClick={() => setTab('search')}>Suche</button>
          <button type="button" role="tab" aria-selected={tab === 'deck'} onClick={() => setTab('deck')}>Deck ({deckSize})</button>
        </nav>
      </header>
      {saveError && <p className="notice notice--error banner" role="alert">{saveError}</p>}

      <main className="columns">
        <section className="pane pane--search" aria-label="Kartensuche">
          <SearchBar
            value={filters.text}
            onChange={(text) => setFilters((f) => ({ ...f, text }))}
            onSubmit={(override) => run(override === undefined ? filters : { ...filters, text: override })}
            busy={search.loading}
          />
          <Filters filters={filters} onChange={patchFilters} onReset={() => { setFilters(emptyFilters); reset(); setEmptyHint(false); }} />
          {emptyHint && <p className="notice notice--error" role="status">Bitte einen Suchbegriff eingeben oder mindestens einen Filter setzen.</p>}
          <CardGrid
            cards={search.cards}
            total={search.total}
            loading={search.loading}
            loadingMore={search.loadingMore}
            error={search.error}
            hasMore={search.hasMore}
            searched={search.searched}
            deckCounts={deckCounts}
            onOpen={setSelected}
            onAdd={add}
            onLoadMore={loadMore}
            onRetry={retry}
          />
        </section>

        <section className="pane pane--deck" aria-label="Deck">
          <DeckManager />
          <FormatPanel validation={validation} />
          <PriceSummary />
          <DeckList validation={validation} />
          <DeckStats />
          <LazyPanel title="Erweiterte Statistik & Tags" loader={loadStats} />
          <LazyPanel title="Starthand & Wahrscheinlichkeit" loader={loadHand} />
          <LazyPanel title="Preisanalyse & Verlauf" loader={loadPriceAnalysis} />
          <LazyPanel title="Sammlung („Habe ich schon“)" loader={loadCollection} />
          <ImportExport />
        </section>
      </main>

      <footer className="footer">
        <p>
          Kartendaten, Preise und Bilder von <a href="https://scryfall.com" target="_blank" rel="noopener noreferrer">Scryfall</a>.
          Scryfall wird nicht von Wizards of the Coast unterstützt oder betrieben. Preise: Cardmarket über Scryfall, ohne Gewähr.
        </p>
        <p>
          Dieses Projekt ist inoffizieller Fan-Content gemäß der{' '}
          <a href="https://company.wizards.com/en/legal/fancontentpolicy" target="_blank" rel="noopener noreferrer">Fan Content Policy</a>.
          Nicht von Wizards of the Coast genehmigt oder unterstützt. Teile der verwendeten Materialien sind Eigentum von
          Wizards of the Coast. ©Wizards of the Coast LLC.
        </p>
      </footer>

      {selected && <CardModal card={selected} onClose={() => setSelected(null)} onAdd={add} />}
    </div>
  );
}
