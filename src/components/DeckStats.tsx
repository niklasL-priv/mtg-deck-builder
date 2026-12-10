import { useDecks } from '../hooks/useDecks';
import { CURVE_MAX, colorPips, countCards, manaCurve, typeGroup } from '../lib/deckStats';
import { frontTypeLine } from '../lib/cardUtils';
import type { ColorSymbol } from '../types/scryfall';

const COLORS: { sym: ColorSymbol; name: string }[] = [
  { sym: 'W', name: 'Weiß' }, { sym: 'U', name: 'Blau' }, { sym: 'B', name: 'Schwarz' },
  { sym: 'R', name: 'Rot' }, { sym: 'G', name: 'Grün' },
];

export function DeckStats() {
  const { activeDeck } = useDecks();
  const played = [...activeDeck.commander, ...activeDeck.main];
  const main = countCards(played);
  const side = countCards(activeDeck.side);
  const lands = countCards(played.filter((e) => typeGroup(frontTypeLine(e.card)) === 'land'));
  const curve = manaCurve(played);
  const maxCurve = Math.max(1, ...curve);
  const pips = colorPips(played);
  const maxPips = Math.max(1, ...Object.values(pips));
  const totalPips = Object.values(pips).reduce((a, b) => a + b, 0);

  return (
    <section className="stats" aria-label="Statistik">
      <h3>Statistik</h3>
      <dl className="stats__numbers">
        <div><dt>Main{activeDeck.commander.length > 0 ? ' + Commander' : ''}</dt><dd>{main}</dd></div>
        <div><dt>Sideboard</dt><dd>{side}</dd></div>
        <div><dt>Gesamt</dt><dd>{main + side}</dd></div>
        <div><dt>Länder / Nicht-Länder</dt><dd>{lands} / {main - lands}</dd></div>
      </dl>

      {main === 0 ? (
        <p className="muted empty">Statistiken erscheinen, sobald das Deck Karten enthält.</p>
      ) : (
        <>
          <h4>Manakurve <span className="muted">(ohne Länder)</span></h4>
          <div className="curve" role="img" aria-label={`Manakurve: ${curve.map((n, i) => `CMC ${i}${i === CURVE_MAX ? '+' : ''}: ${n}`).join(', ')}`}>
            {curve.map((n, i) => (
              <div key={i} className="curve__col">
                <span className="curve__n">{n || ''}</span>
                <div className="curve__bar" style={{ height: `${(n / maxCurve) * 100}%` }} />
                <span className="curve__label">{i === CURVE_MAX ? `${i}+` : i}</span>
              </div>
            ))}
          </div>

          <h4>Farbverteilung <span className="muted">(Manasymbole)</span></h4>
          {totalPips === 0 ? (
            <p className="muted empty">Keine farbigen Manasymbole.</p>
          ) : (
            <div className="pips">
              {COLORS.filter((c) => pips[c.sym] > 0).map((c) => (
                <div key={c.sym} className="pips__row">
                  <span className={`pips__sym chip--${c.sym}`} title={c.name}>{c.sym}</span>
                  <div className="pips__track"><div className={`pips__bar bar--${c.sym}`} style={{ width: `${(pips[c.sym] / maxPips) * 100}%` }} /></div>
                  <span className="pips__n">{pips[c.sym]} <span className="muted">({Math.round((pips[c.sym] / totalPips) * 100)} %)</span></span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
