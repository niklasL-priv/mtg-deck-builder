import { useDecks } from '../hooks/useDecks';
import { COLORS, averageCmc, colorSources, curveSplit, landCount, landVerdict, rarityDistribution, typeDistribution, type CountRow } from '../lib/analysis';
import { CURVE_MAX, colorPips } from '../lib/deckStats';
import { FORMAT_RULES, landRecommendation } from '../lib/formatRules';
import { countForTag, tagCounts, templateStatus, templatesFor } from '../lib/tags';

const COLOR_NAME = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' } as const;

function Dist({ rows }: { rows: CountRow[] }) {
  const total = rows.reduce((n, r) => n + r.count, 0);
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <table className="table"><tbody>
      {rows.map((r) => (
        <tr key={r.key}><th scope="row">{r.label}</th>
          <td><span className="bar"><span className="bar__fill" style={{ width: `${(r.count / max) * 100}%` }} /></span></td>
          <td className="num">{r.count} <span className="muted">({Math.round((r.count / total) * 100)} %)</span></td></tr>
      ))}
    </tbody></table>
  );
}

export default function StatsPanel() {
  const { activeDeck } = useDecks();
  const played = [...activeDeck.commander, ...activeDeck.main];
  if (played.length === 0) return <p className="muted empty">Statistiken erscheinen, sobald das Deck Karten enthält.</p>;

  const avg = averageCmc(played);
  const lands = landCount(played);
  const range = landRecommendation(activeDeck.format);
  const verdict = landVerdict(lands, range);
  const split = curveSplit(played);
  const maxCurve = Math.max(1, ...split.creatures.map((n, i) => n + (split.others[i] ?? 0)));
  const pips = colorPips(played);
  const totalPips = Object.values(pips).reduce((a, b) => a + b, 0);
  const { sources, unknown } = colorSources(played);
  const colorRows = COLORS.filter((c) => pips[c] > 0 || sources[c].lands + sources[c].others > 0);
  const maxSrc = Math.max(1, ...colorRows.map((c) => sources[c].lands + sources[c].others));
  const counts = tagCounts([...played, ...activeDeck.side]);
  const templates = templatesFor(activeDeck.format);

  return (
    <div className="analysis">
      <dl className="stats__numbers">
        <div><dt>Ø Manakosten (ohne Länder)</dt><dd>{avg === null ? '–' : avg.toFixed(2)}</dd></div>
        <div><dt>Länder</dt><dd>{lands}</dd></div>
      </dl>
      <p className={`notice ${verdict === 'ok' ? '' : 'notice--error'}`}>
        Faustregel {FORMAT_RULES[activeDeck.format].label}: {range.min}–{range.max} Länder.{' '}
        {verdict === 'ok' ? 'Deine Länderzahl liegt im Bereich.' : verdict === 'low' ? `Du hast ${range.min - lands} weniger als empfohlen.` : `Du hast ${lands - range.max} mehr als empfohlen.`}
      </p>

      <h4>Manakurve <span className="muted">(ohne Länder)</span></h4>
      <div className="curve" role="img" aria-label={`Manakurve, Kreaturen und Nicht-Kreaturen: ${split.creatures.map((n, i) => `CMC ${i}${i === CURVE_MAX ? '+' : ''}: ${n} Kreaturen, ${split.others[i] ?? 0} andere`).join('; ')}`}>
        {split.creatures.map((n, i) => {
          const o = split.others[i] ?? 0;
          return (
            <div key={i} className="curve__col">
              <span className="curve__n">{n + o || ''}</span>
              <div className="curve__bar curve__bar--stack" style={{ height: `${((n + o) / maxCurve) * 100}%` }}>
                <span className="curve__seg curve__seg--other" style={{ flex: o }} />
                <span className="curve__seg curve__seg--creature" style={{ flex: n }} />
              </div>
              <span className="curve__label">{i === CURVE_MAX ? `${i}+` : i}</span>
            </div>
          );
        })}
      </div>
      <p className="legend"><span className="swatch swatch--creature" /> Kreaturen <span className="swatch swatch--other" /> Nicht-Kreaturen</p>

      <h4>Farbbedarf vs. Farbquellen</h4>
      {colorRows.length === 0 ? <p className="muted empty">Keine farbigen Symbole oder Quellen.</p> : (
        <table className="table">
          <thead><tr><th scope="col">Farbe</th><th scope="col">Bedarf (Symbole)</th><th scope="col">Quellen (Länder + andere)</th></tr></thead>
          <tbody>
            {colorRows.map((c) => {
              const src = sources[c];
              return (
                <tr key={c}>
                  <th scope="row"><span className={`pips__sym chip--${c}`}>{c}</span> {COLOR_NAME[c]}</th>
                  <td>{pips[c]} <span className="muted">({totalPips ? Math.round((pips[c] / totalPips) * 100) : 0} %)</span></td>
                  <td>
                    <span className="bar" title={`${src.lands} Länder, ${src.others} andere`}><span className="bar__fill" style={{ width: `${((src.lands + src.others) / maxSrc) * 100}%` }} /></span>
                    {src.lands + src.others} <span className="muted small">({src.lands} + {src.others})</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {unknown > 0 && <p className="notice notice--error">Bei {unknown} Ländern fehlen Mana-Daten (alte Kartendaten). „Kartendaten nachladen“ im Format-Bereich aktualisiert sie.</p>}

      <h4>Typen</h4><Dist rows={typeDistribution(played)} />
      <h4>Seltenheit</h4><Dist rows={rarityDistribution(played)} />

      <h4>Tags</h4>
      {counts.length === 0 && templates.length === 0 && <p className="muted empty">Noch keine Tags. Vergib sie in der Deckliste über „Tags“ (z. B. Removal, Ramp, Draw, Wincon).</p>}
      {counts.length > 0 && (
        <table className="table"><tbody>{counts.map((c) => (
          <tr key={c.tag}><th scope="row">{c.tag}</th><td className="num">{c.count}</td></tr>
        ))}</tbody></table>
      )}
      {templates.length > 0 && (
        <>
          <h5>Commander-Richtwerte <span className="muted">(Hinweis, keine Regel)</span></h5>
          <table className="table"><tbody>{templates.map((t) => {
            const n = countForTag(counts, t.tag);
            const st = templateStatus(n, t);
            return (
              <tr key={t.tag}>
                <th scope="row">{t.tag}</th>
                <td className="num">{n} <span className="muted">/ {t.min === t.max ? t.min : `${t.min}–${t.max}`}</span></td>
                <td className={`tpl tpl--${st}`}>{st === 'ok' ? '✓ im Bereich' : st === 'below' ? `${t.min - n} unter Richtwert` : 'über Richtwert'}</td>
              </tr>
            );
          })}</tbody></table>
        </>
      )}
    </div>
  );
}
