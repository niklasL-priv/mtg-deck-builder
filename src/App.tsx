import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CardGrid } from './components/CardGrid';
import { CardModal } from './components/CardModal';
import { DeckPane } from './components/DeckPane';
import { FilterBar } from './components/FilterBar';
import { Icon } from './components/Icon';
import { ImportExport, type IETab } from './components/ImportExport';
import { Legal } from './components/Legal';
import { LazyPanel } from './components/LazyPanel';
import { MorePane, SummaryBar, TabBar, type MobileTab } from './components/MobileChrome';
import { ResultsBar, CARD_SIZES, type CardSize } from './components/ResultsBar';
import { SearchBar } from './components/SearchBar';
import { SettingsPanel } from './components/SettingsPanel';
import { SharedDeckView } from './components/SharedDeckView';
import { ShareButton } from './components/ShareButton';
import { Sheet } from './components/Sheet';
import { Sidebar } from './components/Sidebar';
import { Toolbar } from './components/Toolbar';
import { useToast } from './components/Toast';
import { useSearchStore } from './hooks/useSearchStore';
import { useCardSearch } from './hooks/useCardSearch';
import { useDecks } from './hooks/useDecks';
import { useIsMobile } from './hooks/useMediaQuery';
import { useOnline } from './hooks/useOnline';
import { usePersistentState } from './hooks/usePersistentState';
import { useResizable } from './hooks/useResizable';
import { useUndoShortcuts } from './hooks/useUndoShortcuts';
import { validateDeck } from './lib/validation';
import { buildQuery, buildSearch, defaultSearchOptions, emptyFilters, type DeckContext, type Filters as FilterState, type SearchOptions } from './lib/queryBuilder';
import { readShareHash } from './lib/share';
import { FORMAT_RULES } from './lib/formatRules';
import { searchLabel } from './lib/searchHistory';
import { storageGet, storageSet } from './lib/storage';
import type { Zone } from './types/deck';
import type { Card } from './types/scryfall';
import type { SortOrder } from './types/scryfall';

const loadCollection = () => import('./components/CollectionPanel');

type SheetId = 'import' | 'export' | 'share' | 'settings' | 'collection';

export function App() {
  const { activeDeck, addCard, setQty, saveError, undo } = useDecks();
  const store = useSearchStore();
  const toast = useToast();
  const mobile = useIsMobile();
  useUndoShortcuts();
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
  const [mtab, setMtab] = useState<MobileTab>('search');
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const [emptyHint, setEmptyHint] = useState(false);
  const [sidebarState, setSidebarState] = usePersistentState<'open' | 'closed'>('mtg.ui.sidebar', 'open', ['open', 'closed']);
  const [cardSize, setCardSize] = usePersistentState<CardSize>('mtg.ui.cardsize', 'M', CARD_SIZES);
  const sidebar = useResizable('mtg.ui.w.sidebar', 240, 200, 360, 1);
  const deckPane = useResizable('mtg.ui.w.deck', 400, 360, 520, -1);
  const sidebarOpen = sidebarState === 'open';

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
  const effectiveOptions = useMemo(() => ({
    ...options, restrictFormat: options.restrictFormat && ctx.legalityKey !== undefined, restrictIdentity: options.restrictIdentity && ctx.commanderIdentity !== undefined,
  }), [options, ctx]);
  const effective = useMemo(() => buildSearch(filters, ctx, effectiveOptions), [filters, ctx, effectiveOptions]);

  const run = useCallback((f: FilterState) => {
    const built = buildSearch(f, ctx, effectiveOptions);
    if (!built.base) {
      reset();
      setEmptyHint(true);
      return;
    }
    setEmptyHint(false);
    store.record(f);
    runSearch({ q: built.q, order: built.order });
  }, [reset, runSearch, ctx, effectiveOptions, store]);

  // Filter wirken sofort (entprellt); Texteingabe sucht erst mit Enter.
  const debounce = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(debounce.current), []);
  const patchFilters = (patch: Partial<FilterState>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    window.clearTimeout(debounce.current);
    if (buildSearch(next, ctx, effectiveOptions).base) debounce.current = window.setTimeout(() => run(next), 350);
  };
  const resetFilters = () => { window.clearTimeout(debounce.current); setFilters({ ...emptyFilters, order: filters.order }); reset(); setEmptyHint(false); };

  // `/` oder Strg/Cmd+K fokussiert die Suche (`/` nicht beim Tippen in Eingabefeldern)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isK = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey);
      if (!isK && (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey)) return;
      const t = e.target;
      if (!isK && t instanceof HTMLElement && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      setMtab('search');
      const input = document.getElementById('search-input');
      if (input && input.offsetParent !== null) { input.focus(); (input as HTMLInputElement).select(); } // sofort, damit direkt weitergetippt werden kann
      else requestAnimationFrame(() => document.getElementById('search-input')?.focus()); // mobil: erst nach Tab-Wechsel sichtbar
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const deckCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of [...activeDeck.main, ...activeDeck.side, ...activeDeck.commander]) {
      m.set(e.card.id, (m.get(e.card.id) ?? 0) + e.qty);
    }
    return m;
  }, [activeDeck]);

  const online = useOnline();
  const validation = useMemo(() => validateDeck(activeDeck), [activeDeck]);
  const add = useCallback((card: Card, zone: Zone) => {
    addCard(zone, card);
    if (window.matchMedia('(max-width: 767px)').matches) toast.show(`${card.name} hinzugefügt`, { action: { label: 'Rückgängig', run: undo }, ms: 3000 });
  }, [addCard, toast, undo]);
  const removeOne = useCallback((card: Card) => { const q = activeDeck.main.find((e) => e.card.id === card.id)?.qty ?? 0; if (q > 0) setQty('main', card.id, q - 1); }, [activeDeck.main, setQty]);

  const recents = useMemo(() => [
    ...store.saved.map((s) => ({ key: `s-${s.id}`, label: s.name, hint: searchLabel(s.filters), group: 'Gespeichert', onChoose: () => { setFilters(s.filters); run(s.filters); } })),
    ...store.history.slice(0, 5).map((f, i) => ({ key: `h-${i}`, label: searchLabel(f), group: 'Verlauf', onChoose: () => { setFilters(f); run(f); } })),
  ], [store.saved, store.history, run]);

  const summary = search.searched ? `${search.cards.length} von ${search.total} ${search.total === 1 ? 'Karte' : 'Karten'}` : '';
  const openSheet = (s: SheetId) => setSheet(s);
  const searchHidden = mobile && mtab !== 'search';
  const deckHidden = mobile && mtab !== 'deck';

  const searchPane = (
    <section className="searchpane" aria-label="Kartensuche" hidden={searchHidden}>
      <div className="searchpane__head material">
        <SearchBar
          value={filters.text}
          onChange={(text) => setFilters((f) => ({ ...f, text }))}
          onSubmit={(override) => run(override === undefined ? filters : { ...filters, text: override })}
          busy={search.loading}
          recents={recents}
        />
        <FilterBar filters={filters} onChange={patchFilters} onReset={resetFilters} extras={effective.extras} ctx={ctx} format={activeDeck.format} options={options} onOptions={setOptions} />
      </div>
      <div className="searchpane__body" data-size={cardSize}>
        {emptyHint && <p className="notice notice--error" role="status">Bitte einen Suchbegriff eingeben oder mindestens einen Filter setzen.</p>}
        <ResultsBar summary={summary} order={filters.order as SortOrder} onOrder={(order) => patchFilters({ order })} size={cardSize} onSize={setCardSize}
          canSave={buildQuery(filters) !== ''} onSave={(name) => { store.save(name.trim() || buildQuery(filters), filters); toast.show('Suche gespeichert'); }} />
        <CardGrid
          cards={search.cards} total={search.total} loading={search.loading} loadingMore={search.loadingMore} error={search.error}
          hasMore={search.hasMore} searched={search.searched} deckCounts={deckCounts}
          onOpen={setSelected} onAdd={add} onRemoveOne={removeOne} onLoadMore={loadMore} onRetry={retry}
        />
        <Legal />
      </div>
    </section>
  );

  const deckAside = (
    <aside className="deckpane" aria-label="Deck" hidden={deckHidden}>
      <DeckPane validation={validation} />
    </aside>
  );

  return (
    <div className="shell" data-mobile={mobile || undefined}>
      <a className="skip" href="#main">Zum Inhalt springen</a>

      {!mobile && sidebarOpen && (
        <>
          <div className="shell__sidebar" style={{ width: sidebar.width }}>
            <Sidebar onCollection={() => openSheet('collection')} onSettings={() => openSheet('settings')} />
          </div>
          <div className="resizer" {...sidebar.handleProps} />
        </>
      )}

      <div className="shell__main">
        <Toolbar
          validation={validation} sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebarState(sidebarOpen ? 'closed' : 'open')}
          onImport={() => openSheet('import')} onExport={() => openSheet('export')} onShare={() => openSheet('share')} onSettings={() => openSheet('settings')}
        />
        {!online && <p className="notice notice--warn banner" role="status"><Icon name="wifiOff" /> Offline – Suche und Preis-Aktualisierung sind nicht verfügbar; bereits geladene Karten und Decks funktionieren weiter. Preise können veraltet sein.</p>}
        {saveError && <p className="notice notice--error banner" role="alert">{saveError}</p>}

        <main className="workspace" id="main" tabIndex={-1} style={mobile ? undefined : { gridTemplateColumns: `minmax(0, 1fr) 6px ${deckPane.width}px` }}>
          {searchPane}
          {!mobile && <div className="resizer" {...deckPane.handleProps} />}
          {deckAside}
          {mobile && mtab === 'decks' && (
            <div className="mobilepane"><Sidebar fullscreen onNavigate={() => setMtab('deck')} onCollection={() => openSheet('collection')} onSettings={() => openSheet('settings')} /></div>
          )}
          {mobile && mtab === 'more' && (
            <div className="mobilepane"><MorePane onImport={() => openSheet('import')} onExport={() => openSheet('export')} onShare={() => openSheet('share')} onCollection={() => openSheet('collection')} onSettings={() => openSheet('settings')} /></div>
          )}
        </main>
      </div>

      {mobile && <><SummaryBar onOpen={() => setMtab('deck')} /><TabBar tab={mtab} onTab={setMtab} /></>}

      {sheet === 'import' && <Sheet title="Import & Export" onClose={() => setSheet(null)}><ImportExport initialTab="import" /></Sheet>}
      {sheet === 'export' && <Sheet title="Import & Export" onClose={() => setSheet(null)}><ImportExport initialTab={'export' as IETab} /></Sheet>}
      {sheet === 'share' && (
        <Sheet title="Link teilen" onClose={() => setSheet(null)} size="sm">
          <div className="stack"><ShareButton onError={(m) => m && toast.show(m, { kind: 'error' })} autoStart /></div>
        </Sheet>
      )}
      {sheet === 'settings' && <Sheet title="Einstellungen" onClose={() => setSheet(null)}><SettingsPanel options={options} onOptions={setOptions} /></Sheet>}
      {sheet === 'collection' && <Sheet title="Sammlung" onClose={() => setSheet(null)} size="lg"><LazyPanel open title="Sammlung" loader={loadCollection} /></Sheet>}

      {shareToken && <SharedDeckView token={shareToken} onClose={closeShare} />}
      {selected && <CardModal card={selected} onClose={() => setSelected(null)} onAdd={(c, z) => { add(c, z); }} />}
    </div>
  );
}
