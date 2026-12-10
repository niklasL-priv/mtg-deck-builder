import type { SearchOptions } from '../lib/queryBuilder';
import { Legal } from './Legal';
import { ThemeToggle } from './ThemeToggle';

/** Einstellungen: Farbschema, Suchsprache, Tastaturkürzel, Rechtliches. */
export function SettingsPanel({ options, onOptions }: { options: SearchOptions; onOptions: (o: SearchOptions) => void }) {
  return (
    <div className="settings">
      <section>
        <h3>Darstellung</h3>
        <ThemeToggle />
      </section>
      <section>
        <h3>Suche</h3>
        <div className="seg seg--full" role="group" aria-label="Suchsprache">
          <button type="button" aria-pressed={options.lang === 'en'} onClick={() => onOptions({ ...options, lang: 'en' })}>Englisch</button>
          <button type="button" aria-pressed={options.lang === 'de'} onClick={() => onOptions({ ...options, lang: 'de' })}>Deutsch</button>
        </div>
        {options.lang === 'de' && <p className="muted small">Deutsch: nur Karten mit deutschem Druck; die Namensvorschläge bleiben englisch.</p>}
      </section>
      <section>
        <h3>Tastaturkürzel</h3>
        <ul className="shortcuts">
          <li><span><kbd>/</kbd> oder <kbd>Strg</kbd> <kbd>K</kbd></span> Suche fokussieren</li>
          <li><span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd></span> Karte im Raster wählen</li>
          <li><span><kbd>Enter</kbd></span> Karte zum Main hinzufügen</li>
          <li><span><kbd>Leertaste</kbd></span> Kartendetail öffnen</li>
          <li><span><kbd>+</kbd> / <kbd>−</kbd></span> Anzahl ändern</li>
          <li><span><kbd>Entf</kbd></span> Karte aus dem Deck entfernen</li>
          <li><span><kbd>Strg</kbd> <kbd>Z</kbd> / <kbd>Y</kbd></span> Rückgängig / Wiederholen</li>
          <li><span>Rechtsklick</span> Kontextmenü (Karten, Zeilen, Decks)</li>
        </ul>
      </section>
      <section>
        <h3>Rechtliches</h3>
        <Legal />
      </section>
    </div>
  );
}
