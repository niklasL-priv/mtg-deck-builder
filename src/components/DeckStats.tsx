import { useDecks } from '../hooks/useDecks';
import { averageCmc } from '../lib/analysis';
import { CURVE_MAX, colorPips, countCards, manaCurve, typeGroup } from '../lib/deckStats';
import { frontTypeLine } from '../lib/cardUtils';
import type { ColorSymbol } from '../types/scryfall';

const COLORS: { sym: ColorSymbol; name: string }[] = [
  { sym: 'W', name: 'Weiß' }, { sym: 'U', name: 'Blau' }, { sym: 'B', name: 'Schwarz' },
  { sym: 'R', name: 'Rot' }, { sym: 'G', name: 'Grün' },
];

/** Kennzahlen-Kacheln, Manakurve und Farbverteilung. */
export function DeckStats() {
  const { activeDeck } = useDecks();
  const played = [...activeDeck.commander, ...activeDeck.main];
  const main = countCards(played);
  const lands = countCards(played.filter((e) => typeGroup(frontTypeLine(e.card)) === 'land'));
  const creatures = countCards(played.filter((e) => typeGroup(frontTypeLine(e.card)) === 'creature'));
  const avg = averageCmc(played);
  const curve = manaCurve(played);
  const maxCurve = Math.max(1, ...curve);
  const pips = colorPips(played);
  const totalPips = Object.values(pips).reduce((a, b) => a + b, 0);

  if (main === 0) {
    return (
      <div className="empty-state">
        <h3>Noch keine Statistik</h3>
        <p>Sobald das Deck Karten enthält, erscheinen hier Manakurve, Farben und Kennzahlen.</p>
      </div>
    );
  }

  return (
    <section className="stats" aria-label="Statistik">
      <dl className="tiles">
        <div className="tile-stat"><dt>Ø Manakosten</dt><dd className="num">{avg === null ? '–' : avg.toFixed(2).replace('.', ',')}</dd></div>
        <div className="tile-stat"><dt>Länder</dt><dd className="num">{lands}</dd></div>
        <div className="tile-stat"><dt>Kreaturen</dt><dd className="num">{creatures}</dd></div>
      </dl>

      <h4 className="stats__h">Manakurve <span className="muted">ohne Länder</span></h4>
      <div className="curve" role="img" aria-label={`Manakurve: ${curve.map((n, i) => `CMC ${i}${i === CURVE_MAX ? '+' : ''}: ${n}`).join(', ')}`}>
        {curve.map((n, i) => (
          <div key={i} className="curve__col">
            <span className="curve__n num">{n || ''}</span>
            <div className="curve__bar" style={{ height: `${(n / maxCurve) * 100}%` }} />
            <span className="curve__label num">{i === CURVE_MAX ? `${i}+` : i}</span>
          </div>
        ))}
      </div>

      <h4 className="stats__h">Farbverteilung <span className="muted">Manasymbole</span></h4>
      {totalPips === 0 ? <p className="muted small">Keine farbigen Manasymbole.</p> : (
        <>
          <div className="stackbar" role="img" aria-label={COLORS.filter((c) => pips[c.sym] > 0).map((c) => `${c.name} ${pips[c.sym]}`).join(', ')}>
            {COLORS.filter((c) => pips[c.sym] > 0).map((c) => <span key={c.sym} className={`stackbar__seg manadot--${c.sym}`} style={{ flexGrow: pips[c.sym] }} />)}
          </div>
          <ul className="legend">
            {COLORS.filter((c) => pips[c.sym] > 0).map((c) => (
              <li key={c.sym}><span className={`manadot manadot--${c.sym}`} aria-hidden /> {c.name} <span className="muted num">{pips[c.sym]} · {Math.round((pips[c.sym] / totalPips) * 100)} %</span></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
