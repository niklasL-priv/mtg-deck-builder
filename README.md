# MTG Deckbuilder

Magic-the-Gathering-Deckbuilder: Vite + React + TypeScript, reines Frontend (kein Backend, keine Datenbank, kein Login). Kartendaten, Bilder und Preise kommen von der [Scryfall-API](https://scryfall.com/docs/api). Reines CSS, State über React-Hooks/Context, Persistenz in `localStorage`. Einzige Laufzeit-Abhängigkeiten: `react`, `react-dom`.

## Setup

```bash
npm install
npm run dev      # Dev-Server auf http://localhost:5173
npm run build    # Typecheck (tsc --noEmit) + Produktions-Build nach dist/ (inkl. sw.js)
npm run preview  # Build lokal ausliefern (Service Worker / Offline testen)
npm test         # Vitest (Unit-Tests)
npm run e2e      # Playwright-Smoke-Test (Suche → Hinzufügen → Preis), API gemockt
```

Voraussetzung: Node 20+. Für `npm run e2e` wird ein Chromium benötigt (`npx playwright install chromium`, oder `PW_CHROMIUM=/pfad/zu/chromium` setzen).
`@playwright/test` ist die einzige Dev-Abhängigkeit für E2E; `@types/node` wird nur für `vite.config.ts` (Service-Worker-Generator) gebraucht.

## Features (Version 2)

**Deckbau**
- **Formatprüfung** (Standard, Pioneer, Modern, Legacy, Vintage, Pauper, Commander, Limited/Freiform): Ampel + Verstoßliste, Mindest-/Maximalgrößen, Sideboard ≤ 15 (Commander: keins), Kopienlimit (Ausnahmen: Standardländer, „beliebig viele“, „bis zu N“), Legalität inkl. Vintage-restricted = 1, Commander-Farbidentität, Commander-Eignung, Partner/Partner with/Background. Verstöße werden an der Karte markiert.
- **Druckwahl** je Eintrag (Dropdown mit Set, Nummer, Preis); Bild und Preis folgen dem Druck. Finish Normal/Foil/Etched je nach `finishes` des Drucks.
- **Ansichten** Liste, Visuell, Text; Gruppierung nach Typ, Manawert, Farbe oder Tag; Drag & Drop zwischen Main, Sideboard, Maybeboard (zählt nicht zum Deck); Hover-Vorschau.
- **Undo/Redo** (Strg+Z / Strg+Y), 100 Schritte je Deck (nur Sitzung, nicht persistent).

**Preise**
- Gesamt-, Zonen-, Kategorie-Preise, Top 10 mit Anteil, Umschalter „aktueller Druck vs. günstigster Druck“.
- **Sammlung** („Habe ich schon“): Import per Text/CSV, vorhanden/fehlt je Karte, „noch zu kaufen“, Export der fehlenden Karten als Cardmarket-Wants-Liste. Abgleich über den Kartennamen.
- **Preisverlauf**: bei jeder Aktualisierung wird die Decksumme gespeichert (max. 30 Stände), Kurve + Karten mit der größten Änderung.

**Analyse** (lazy geladen)
- Kurve (Kreaturen/Nicht-Kreaturen, ohne Länder), Ø-Manawert, Farbbedarf vs. Quellen (`produced_mana`), Landanzahl mit Empfehlung, Typ- und Seltenheitsverteilung.
- **Starthand-Simulator** (London Mulligan) und hypergeometrische Wahrscheinlichkeit „mindestens N Karten aus Auswahl X bis Zug T“.
- **Tags** mit Zählern; Commander-Vorlagen-Tags (Ramp, Draw, Removal, …) mit Richtwerten – nur als Hinweis.

**Suche & Austausch**
- Suchverlauf, gespeicherte Suchen, automatische (abschaltbare) Filter „legal im Deck-Format“ und „Commander-Farbidentität“, deutsche Kartennamen (`lang:de`, nur wo es deutsche Drucke gibt). Kürzel: `/` fokussiert die Suche, Pfeiltasten im Raster, Enter fügt hinzu, `+`/`-` ändern die Menge, Leertaste öffnet die große Ansicht.
- **Import** Text, Moxfield, Archidekt (Kategorien → Zone/Tags, `^Foil^`), MTGA. **Export** MTGA, MTGO (`.dek`), Text, CSV mit Preisen, Druckansicht (Proxys 3×3 je A4 in 63×88 mm, unveränderte Scryfall-Bilder).
- **Backup** aller Decks + Sammlung als JSON; Wiederherstellen mit Konfliktabfrage (Kopie / überschreiben / überspringen).
- **Teilen ohne Backend**: Deck als komprimierte URL (`#share=…`, deflate + Base64url), geöffnet schreibgeschützt mit „Kopie speichern“.

**PWA & Offline**
- Installierbar (Manifest, Icons). Der Service Worker (`scripts/sw.template.js`, beim Build von einem kleinen Vite-Plugin mit Precache-Liste gefüllt – keine Zusatzabhängigkeit) hält die App-Shell offline vor und cached Kartenbilder (`*.scryfall.io`, begrenzt auf ~1300 Einträge ≈ 100 MB).
- Der API-Cache dient 7 Tage als Fallback bei Netzfehlern („stale-if-error“); „Preise aktualisieren“ liefert offline **nie** stillschweigend alte Daten als frisch. Offline-Hinweis oben, Preise älter als 7 Tage werden markiert (⏱).
- Der Service Worker wird nur im Produktions-Build registriert (`npm run build && npm run preview`).

**Barrierefreiheit & Darstellung**: durchgehend per Tastatur bedienbar, Alt-Texte, Fokusfalle + Fokus-Rückgabe in Dialogen, „Zum Inhalt springen“-Link, Dark Mode (folgt dem System, umschaltbar: Automatisch/Hell/Dunkel).

## Datenmodell und Migration

`localStorage`-Schlüssel: `mtg.decks` (`{version, decks, activeId}`, aktuell **Schema 2**), `mtg.collection`, `mtg.pricehistory`, `mtg.searches`, `mtg.ui.*`, API-Cache `mtg:api:v2:*`.
Prototyp-Decks (`mtg.decks.v1`, Schema 1 mit `foil: boolean`) werden beim Start gelesen und in `src/lib/migrate.ts` nach Schema 2 überführt (Format `freeform`, `finish`, leere Tags/Maybeboard); der alte Schlüssel wird nie überschrieben oder gelöscht. Weitere Schema-Änderungen werden als zusätzlicher Schritt in `migrate()` ergänzt.

## Scryfall-Regeln und CORS

- Scryfall sendet `access-control-allow-origin: *` und beantwortet auch den Preflight für `POST /cards/collection`. **Ein Dev-Proxy ist nicht nötig.**
- Browser erlauben kein Setzen des `User-Agent`; `Accept: application/json` wird bei jedem Request gesetzt.
- Zentraler Client `src/api/scryfall.ts`: Queue (≥ 100 ms Abstand, abbrechbar), Backoff bei 429/502/503/504 (mindestens `Retry-After`, ≤ 4 Wiederholungen), Cache (Speicher + `localStorage`, 24 h frisch, 7 Tage als Offline-Fallback; Antworten > 400 KB nur im Speicher), `slimCard` reduziert Antworten auf benötigte Felder.
- Bilder werden unverändert eingebunden (kein Zuschneiden, keine Verzerrung, keine Farbänderung); kleine Bilder im Raster, normal/groß in Vorschau und Modal.

## UI (Redesign)

- Desktop: Seitenleiste (Decks nach Format, durchsuchbar, einklappbar) · Suche mit Filter-Chips und Kartenraster (S/M/L) · aktives Deck rechts (Liste | Bilder | Statistik). Seitenleiste und Deck-Bereich sind per Maus oder Pfeiltasten in der Breite änderbar (gespeichert).
- Kürzel: `/` oder Strg/Cmd+K fokussiert die Spotlight-Suche; Rechtsklick bzw. langes Drücken öffnet Kontextmenüs; Löschen bietet „Rückgängig“ im Toast.
- Mobil (< 768 px): untere Tab-Leiste (Suche · Deck · Decks · Mehr), Filter und Kartendetails als Bottom Sheets, schmale Summenleiste.
- Hell/Dunkel automatisch oder manuell (Einstellungen). Plain CSS mit Variablen, keine UI-Bibliothek, Systemschrift.
- Filter wirken sofort; der Text der Suche wird mit Enter ausgeführt. `PriceSummary`, `FormatPanel`, `DeckManager`, `Filters` und `SearchExtras` sind in neuen Komponenten (DeckHeader, DeckPane, Sidebar, FilterBar …) aufgegangen.

## Architektur

```
src/
  api/scryfall.ts      Client: Queue, Cache, Retry, Endpunkte
  types/               Scryfall- und Deck-Typen
  lib/                 reine, getestete Logik: queryBuilder, deckParser, validation, formatRules,
                       price, priceStats, priceHistory, collection, analysis, tags, hypergeo, hand,
                       exporters, backup, share, migrate, pwa …
  hooks/               useDecks (Reducer + Undo/Redo), useCollection, usePriceHistory, useCheapest, …
  components/          UI; schwere Panels (Preisanalyse, Sammlung, Statistik, Hand) sind lazy
  styles/              tokens.css (Design-Tokens, hell/dunkel), base.css (Buttons, Felder, Segmented, Switch …),
                       layout.css (Shell, Seitenleiste, Panes, Tab-Leiste), components.css
scripts/sw.template.js Service-Worker-Vorlage
e2e/                   Playwright-Smoke-Test
```

Performance: 250 Einträge ohne Ruckeln (Zeilen sind memoisiert, Aktionen in eigenem stabilem Context); Haupt-Bundle ≈ 112 kB gzip (Ziel < 200 kB), Analyse-Panels als eigene Chunks.

## Bekannte Einschränkungen

- Preise: Cardmarket-Trendpreise via Scryfall, keine Live-Angebote. Scryfall liefert keinen EUR-Preis für Etched – es wird der Foil-, sonst der Normalpreis verwendet (mit `*` markiert).
- Deutsche Namen: die Suche findet sie nur, wenn es einen deutschen Druck gibt; Autocomplete ist englisch.
- Undo-Verlauf wird nicht gespeichert; das Backup enthält Decks und Sammlung, aber keinen Preisverlauf.
- Sammlungsabgleich per Kartenname (nicht pro Druck).
- Kartenbilder offline gibt es nur für bereits angesehene Karten; ob der Browser Bilder aus `scryfall.io` cachen darf, hängt von deren CORS-Antwort ab (sonst „opaque“-Fallback, was im Speicherkontingent größer zählt).
- `localStorage` hat ca. 5 MB; bei Überlauf erscheint eine Warnung, dann hilft Export/Backup.
- Nicht enthalten: Konten, Server, Geräte-Sync, Cardmarket-API/Scraping, KI-Empfehlungen.

## Rechtliches

Kartendaten, Preise und Bilder von Scryfall. Inoffizieller Fan-Content gemäß der Wizards of the Coast Fan Content Policy; nicht von Wizards genehmigt. Teile der Materialien sind Eigentum von Wizards of the Coast. ©Wizards of the Coast LLC.
