# MTG Deckbuilder (Prototyp)

Leichtgewichtiger Magic-the-Gathering-Deckbuilder: Vite + React + TypeScript, reines Frontend (kein Backend, keine Datenbank, kein Login). Kartendaten, Bilder und Preise kommen von der [Scryfall-API](https://scryfall.com/docs/api).

## Setup

```bash
npm install
npm run dev      # Dev-Server auf http://localhost:5173
npm run build    # Typecheck (tsc --noEmit) + Produktions-Build nach dist/
npm test         # Vitest (Unit-Tests)
```

Voraussetzung: Node 20+.

## Features

- **Suche** mit Autocomplete (Debounce 200 ms, ab 2 Zeichen, Abbruch veralteter Requests, ↑ ↓ Enter Esc), Kartenraster mit Lazy Loading, große Ansicht per Klick, Umdrehen doppelseitiger Karten, „Mehr laden“.
- **Filter** (Farben mit genau/enthält/höchstens, Typ, CMC, Seltenheit, Format, Edition, Oracle-Text, Max-Preis, Sortierung). Der erzeugte Scryfall-Query wird zum Debuggen angezeigt.
- **Decks**: mehrere Decks (anlegen, umbenennen, duplizieren, löschen), Main / Sideboard / optional Commander, Gruppierung nach Typ und CMC, Statistik (Kartenzahl, Manakurve, Farbverteilung nach Manasymbolen). Persistenz in `localStorage`.
- **Preise** (`prices.eur`, Fallback `eur_foil`; Foil-Toggle pro Eintrag): Einzel-/Zeilen-/Gesamtpreise, Karten ohne Preis werden markiert und gezählt, „Preise aktualisieren“ (Batch über `/cards/collection`), „Günstigste Version“ pro Karte und „Mindestpreis berechnen“ für das ganze Deck.
- **Import/Export** als Text (`4 Lightning Bolt`, `1 Sol Ring (C21) 263`, `*F*` für Foil, Sideboard nach Leerzeile oder per `Sideboard`/`Commander`/`Deck`-Überschrift). Der Import löst über `/cards/collection` auf und meldet nicht gefundene Karten.

## Scryfall-Regeln und CORS

- Scryfall sendet `access-control-allow-origin: *` und beantwortet auch den Preflight für `POST /cards/collection`. **Ein Dev-Proxy ist deshalb nicht nötig** (geprüft mit Preflight-Request). Sollte sich das ändern, wäre `server.proxy` in `vite.config.ts` der Ort für einen Proxy.
- Browser erlauben kein Setzen des `User-Agent`; der Browser sendet seinen eigenen. `Accept: application/json` wird bei jedem Request gesetzt.
- Zentraler Client in `src/api/scryfall.ts`:
  - **Queue**: Request-Starts mit mindestens 100 ms Abstand (max. ~10/s). Wartende Requests lassen sich per `AbortSignal` abbrechen.
  - **429/502/503/504**: Backoff (2 s · 2ⁿ, mindestens `Retry-After`), die gesamte Queue pausiert, maximal 4 Wiederholungen.
  - **Cache**: Map im Speicher + `localStorage` mit Zeitstempel, TTL 24 h. Antworten über ~400 KB (große Suchseiten) bleiben nur im Speicher. Bei vollem Speicher wird der API-Cache geleert. „Preise aktualisieren“ umgeht den Cache lesend.
  - Antworten werden auf die benötigten Felder reduziert (`slimCard`), damit Decks und Cache klein bleiben.
- Bilder (`*.scryfall.io`) werden unverändert eingebunden: kein Zuschneiden, keine Rundung, kein Filter, Seitenverhältnis 488:680.

## Architektur

```
src/
  api/scryfall.ts      Client: Queue, Cache, Retry, Endpunkte
  types/               Scryfall-Typen (nur benötigte Felder), Deck-Typen
  lib/                 reine Logik (getestet): queryBuilder, deckParser, price, deckStats
                       + cardUtils, importDeck (Auflösung via /cards/collection), storage
  hooks/               useAutocomplete, useCardSearch, useDecks (Context + Reducer), useCheapest
  components/          SearchBar, Filters, CardGrid, CardImage, CardModal, DeckManager,
                       DeckList, DeckStats, PriceSummary, ImportExport
  App.tsx              Layout: Desktop zweispaltig, mobil Tabs (Suche | Deck)
```

State: `useReducer` im `DecksProvider` (Context); jede Änderung wird in `localStorage` (`mtg.decks.v1`) gespeichert. Ein Eintrag ist ein konkreter Druck (Scryfall-ID); gleiche Drucke werden zusammengeführt.

## Bekannte Einschränkungen

- **Preise** sind Cardmarket-Trendpreise via Scryfall (täglich aktualisiert), keine Live-Angebote. „Günstigste Version“ vergleicht Drucke nach `prices.eur` (bzw. `eur_foil` bei Foil) und lädt höchstens 3 Seiten (525 Drucke) je Karte. Das Deck-weite Berechnen braucht pro Karte ≥ 1 Request, also bei großen Decks einige Sekunden (Queue: 10 req/s). Es lässt sich abbrechen.
- Die Sortierung nach Preis nutzt Scryfalls Standardrichtung (`dir=auto`); eine Richtungswahl gibt es nicht.
- Beim Farbfilter wird „Farblos“ ignoriert, sobald eine echte Farbe gewählt ist (Scryfall kennt keine Mischung).
- Kategorie „Land“ hat Vorrang vor „Kreatur“ (z. B. Dryad Arbor zählt als Land); Karten ohne bekannten Typ (z. B. Battle) landen unter „Sonstiges“.
- Der Import erkennt ein Sideboard nach Leerzeile nur, wenn keine Überschriften (`Deck`, `Sideboard`, `Commander`) vorkommen. Fehlt ein gewünschter Druck, wird der Standarddruck verwendet und das gemeldet.
- Commander: keine Regelprüfung (Farbidentität, Singleton, Deckgröße). Es gibt nur die Zone.
- `localStorage` hat ca. 5 MB; bei sehr vielen Decks erscheint eine Warnung, dann hilft der Textexport.

## Rechtliches

Kartendaten, Preise und Bilder von Scryfall. Inoffizieller Fan-Content gemäß der Wizards of the Coast Fan Content Policy; nicht von Wizards genehmigt. Teile der Materialien sind Eigentum von Wizards of the Coast. ©Wizards of the Coast LLC.
