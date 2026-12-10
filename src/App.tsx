import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { SharedDeckView } from './components/SharedDeckView';
import { SearchExtras } from './components/SearchExtras';
import { SearchBar } from './components/SearchBar';
import { useSearchStore } from './hooks/useSearchStore';
import { useCardSearch } from './hooks/useCardSearch';
import { useDecks } from './hooks/useDecks';
import { countCards } from './lib/deckStats';
import { validateDeck } from './lib/validation';
import { buildSearch, defaultSearchOptions, emptyFilters, type DeckContext, type Filters as FilterState, type SearchOptions } from './lib/queryBuilder';
import { readShareHash } from './lib/share';
import { FORMAT_RULES } from './lib/formatRules';
import { storageGet, storageSet } from './lib/storage';
import { useOnline } from './hooks/useOnline';
import { ThemeToggle } from './components/ThemeToggle';
import type { Zone } from './types/deck';
import type { Card } from './types/scryfall';

const loadPriceAnalysis = () => import('./components/PriceAnalysis');
const loadStats = () => import('./components/StatsPanel');
const loadHand = () => import('./components/HandPanel');
const loadCollection = () => import('./components/CollectionPanel');

export function App() {
  const { activeDeck, addCard, setQty, saveError } = useDecks();
  const store = useSearchStore();
  const [shareToken, setShareToken] = useState(() => readShareHash(location.hash));
  useEffect(() => {
    const onHash = () => setShareToken(readShareHash(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const closeShare = () => { history.replaceState(null, '', `${location.pathname}${location.search}`); setShareToken(null); };
  const { state: search, search: runSearch, loadMore, retry, reset } = useCardSearch();
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [selected, setSelected] = useState<Card | null>(null);
  const [tab, setTab] = useState<'search' | 'deck'>('search');
  const [emptyHint, setEmptyHint] = useState(false);

  const [options, setOptionsState] = useState<SearchOptions>(() => {
    try { return { ...defaultSearchOptions, ...(JSON.parse(storageGet('mtg.ui.searchopts') ?? '{}') as Partial<SearchOptions>) }; } catch { return defaultSearchOptions; }
  });
  const setOptions = (o: SearchOptions) => { setOptionsState(o); storageSet('mtg.ui.searchopts', JSON.stringify(o)); };

  // Kontext des aktiven Decks für automatische Zusatzfilter
  const ctx = useMemo<DeckContext>(() => {
    const key = FORMAT_RULES[activeDeck.format].legalityKey;
    const cmds = activeDeck.commander;
    return {
      legalityKey: key,
      commanderIdentity: activeDeck.format === 'commander' && cmds.length > 0 ? [...new Set(cmds.flatMap((e) => e.card.color_identity ?? []))] : undefined,
    };
  }, [activeDeck.format, activeDeck.commander]);
  const effective = useMemo(() => buildSearch(filters, ctx, {
    ...options, restrictFormat: options.restrictFormat && ctx.legalityKey !== undefined, restrictIdentity: options.restrictIdentity && ctx.commanderIdentity !== undefined,
  }), [filters, ctx, options]);

  const run = useCallback((f: FilterState) => {
    const built = buildSearch(f, ctx, { ...options, restrictFormat: options.restrictFormat && ctx.legalityKey !== undefined, restrictIdentity: options.restrictIdentity && ctx.commanderIdentity !== undefined });
    if (!built.base) {
      reset();
      setEmptyHint(true);
      return;
    }
    setEmptyHint(false);
    store.record(f);
    runSearch({ q: built.q, order: built.order });
  }, [reset, runSearch, ctx, options, store]);

  // `/` fokussiert die Suche (außer beim Tippen in Eingabefeldern)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      setTab('search');
      const input = document.getElementById('search-input');
      if (input && input.offsetParent !== null) input.focus(); // sofort, damit direkt weitergetippt werden kann
      else requestAnimationFrame(() => document.getElementById('search-input')?.focus()); // mobil: erst nach Tab-Wechsel sichtbar
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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

  const online = useOnline();
  const validation = useMemo(() => validateDeck(activeDeck), [activeDeck]);
  const add = (card: Card, zone: Zone) => addCard(zone, card);
  const deckSize = countCards(activeDeck.main) + countCards(activeDeck.side) + countCards(activeDeck.commander);

  return (
    <div className="app" data-tab={tab}>
      <a className="skip" href="#main">Zum Inhalt springen</a>
      <header className="header">
        <h1>MTG Deckbuilder</h1>
        <nav className="tabs" role="tablist" aria-label="Ansicht">
          <button type="button" role="tab" aria-selected={tab === 'search'} onClick={() => setTab('search')}>Suche</button>
          <button type="button" role="tab" aria-selected={tab === 'deck'} onClick={() => setTab('deck')}>Deck ({deckSize})</button>
        </nav>
        <ThemeToggle />
      </header>
      {!online && <p className="notice banner" role="status">Offline – Suche und Preis-Aktualisierung sind nicht verfügbar; bereits geladene Karten und Decks funktionieren weiter. Preise können veraltet sein.</p>}
      {saveError && <p className="notice notice--error banner" role="alert">{saveError}</p>}

      <main className="columns" id="main" tabIndex={-1}>
        <section className="pane pane--search" aria-label="Kartensuche">
          <SearchBar
            value={filters.text}
            onChange={(text) => setFilters((f) => ({ ...f, text }))}
            onSubmit={(override) => run(override === undefined ? filters : { ...filters, text: override })}
            busy={search.loading}
          />
          <SearchExtras filters={filters} ctx={ctx} format={activeDeck.format} options={options} onOptions={setOptions} store={store}
            onRun={(f) => { setFilters(f); run(f); }} />
          <Filters extras={effective.extras} filters={filters} onChange={patchFilters} onReset={() => { setFilters(emptyFilters); reset(); setEmptyHint(false); }} />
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
            onRemoveOne={(card) => { const q = activeDeck.main.find((e) => e.card.id === card.id)?.qty ?? 0; if (q > 0) setQty('main', card.id, q - 1); }}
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
        <details className="shortcuts">
          <summary>Tastaturkürzel</summary>
          <ul>
            <li><kbd>/</kbd> Suche fokussieren</li>
            <li>Im Kartenraster: <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> Karte wählen, <kbd>Enter</kbd> zum Main hinzufügen, <kbd>Leertaste</kbd> große Ansicht, <kbd>+</kbd>/<kbd>−</kbd> Anzahl im Main ändern</li>
            <li>In der Deckliste (Kartenname fokussiert): <kbd>+</kbd>/<kbd>−</kbd> Anzahl, <kbd>Entf</kbd> entfernen</li>
            <li><kbd>Strg</kbd>+<kbd>Z</kbd> rückgängig, <kbd>Strg</kbd>+<kbd>Y</kbd> wiederholen</li>
            <li>Suchfeld: <kbd>↑</kbd><kbd>↓</kbd> Vorschlag, <kbd>Enter</kbd> übernehmen, <kbd>Esc</kbd> schließen</li>
          </ul>
        </details>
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

      {shareToken && <SharedDeckView token={shareToken} onClose={closeShare} />}
      {selected && <CardModal card={selected} onClose={() => setSelected(null)} onAdd={add} />}
    </div>
  );
}
