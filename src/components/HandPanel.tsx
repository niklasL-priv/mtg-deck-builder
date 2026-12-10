import { useMemo, useState } from 'react';
import { useDecks } from '../hooks/useDecks';
import { draw, keep, mulligan, newGame, putOnBottom, MAX_MULLIGANS, type HandState } from '../lib/hand';
import { cardsSeen, hypergeoAtLeast } from '../lib/hypergeo';
import { matchTag, tagCounts } from '../lib/tags';
import { frontTypeLine } from '../lib/cardUtils';
import { typeGroup } from '../lib/deckStats';
import type { Card } from '../types/scryfall';
import { CardImage } from './CardImage';
import { HoverCard } from './HoverCard';

const pct = (p: number) => `${(p * 100).toFixed(1).replace('.', ',')} %`;

function Probability({ main }: { main: { card: Card; qty: number; tags: string[] }[] }) {
  const [target, setTarget] = useState('');
  const [minCount, setMinCount] = useState(1);
  const [turn, setTurn] = useState(3);
  const [onPlay, setOnPlay] = useState(true);

  const size = main.reduce((n, e) => n + e.qty, 0);
  const tags = useMemo(() => tagCounts(main.map((e) => ({ ...e, finish: 'nonfoil' as const, fetchedAt: 0 }))), [main]);
  const names = useMemo(() => [...new Set(main.map((e) => e.card.name))].sort(), [main]);

  const K = useMemo(() => {
    if (target.startsWith('tag:')) return matchTag(main.map((e) => ({ ...e, finish: 'nonfoil' as const, fetchedAt: 0 })), target.slice(4));
    if (target.startsWith('card:')) return main.filter((e) => e.card.name === target.slice(5)).reduce((n, e) => n + e.qty, 0);
    if (target === 'lands') return main.filter((e) => typeGroup(frontTypeLine(e.card)) === 'land').reduce((n, e) => n + e.qty, 0);
    return 0;
  }, [target, main]);

  const seen = Math.min(size, cardsSeen(turn, onPlay));
  const p = target ? hypergeoAtLeast(size, K, seen, minCount) : null;

  return (
    <div>
      <div className="filters__grid">
        <label>Auswahl
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">– wählen –</option>
            <option value="lands">Länder</option>
            {tags.length > 0 && <optgroup label="Tags">{tags.map((t) => <option key={t.tag} value={`tag:${t.tag}`}>{t.tag} ({t.count})</option>)}</optgroup>}
            <optgroup label="Karten">{names.map((n) => <option key={n} value={`card:${n}`}>{n}</option>)}</optgroup>
          </select>
        </label>
        <label>Mindestens
          <input type="number" min={1} max={20} value={minCount} onChange={(e) => setMinCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
        </label>
        <label>bis Zug
          <input type="number" min={1} max={20} value={turn} onChange={(e) => setTurn(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
        </label>
        <fieldset className="inline">
          <label className="inline"><input type="radio" name="playdraw" checked={onPlay} onChange={() => setOnPlay(true)} /> Auf dem Spiel</label>
          <label className="inline"><input type="radio" name="playdraw" checked={!onPlay} onChange={() => setOnPlay(false)} /> Am Zug (zieht)</label>
        </fieldset>
      </div>
      {p === null ? <p className="muted empty">Wähle ein Tag oder eine Karte (Tags vergibst du in der Deckliste).</p> : (
        <>
          <p className="analysis__total">{pct(p)}</p>
          <p className="muted small">
            Mindestens {minCount} von {K} Treffern im Main ({size} Karten) in den ersten {seen} Karten (Zug {turn}, {onPlay ? 'auf dem Spiel' : 'am Zug'}).
            {K === 0 && ' Die Auswahl enthält keine Karten.'}
          </p>
          <table className="table">
            <thead><tr><th scope="col">Zug</th>{[1, 2, 3, 4, 5, 6, 8, 10].map((t) => <th key={t} scope="col" className="num">{t}</th>)}</tr></thead>
            <tbody><tr><th scope="row">≥ {minCount}</th>{[1, 2, 3, 4, 5, 6, 8, 10].map((t) => <td key={t} className="num">{Math.round(hypergeoAtLeast(size, K, Math.min(size, cardsSeen(t, onPlay)), minCount) * 100)} %</td>)}</tr></tbody>
          </table>
        </>
      )}
    </div>
  );
}

function Simulator({ cards }: { cards: Card[] }) {
  const [game, setGame] = useState<HandState<Card> | null>(null);
  const [selected, setSelected] = useState<number[]>([]);

  const start = () => { setGame(newGame(cards)); setSelected([]); };
  const lands = game ? game.hand.filter((c) => typeGroup(frontTypeLine(c)) === 'land').length : 0;
  const toggle = (i: number) => setSelected((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));

  return (
    <div>
      <div className="inline">
        <button type="button" className="btn btn--primary" onClick={start} disabled={cards.length < 7}>{game ? 'Neue Hand' : 'Starthand ziehen'}</button>
        {game?.phase === 'choose' && (
          <>
            <button type="button" className="btn" onClick={() => setGame(keep(game))}>Behalten</button>
            <button type="button" className="btn" onClick={() => setGame(mulligan(game))} disabled={game.mulligans >= MAX_MULLIGANS}>Mulligan</button>
          </>
        )}
        {game?.phase === 'bottom' && (
          <button type="button" className="btn btn--primary" disabled={selected.length !== game.mulligans}
            onClick={() => { setGame(putOnBottom(game, selected)); setSelected([]); }}>
            {game.mulligans} Karte(n) nach unten legen ({selected.length}/{game.mulligans})
          </button>
        )}
        {game?.phase === 'playing' && <button type="button" className="btn" onClick={() => setGame(draw(game))} disabled={game.library.length === 0}>Karte ziehen</button>}
      </div>
      {cards.length < 7 && <p className="muted empty">Das Main-Deck braucht mindestens 7 Karten.</p>}
      {game && (
        <>
          <p className="muted small" role="status">
            {game.phase === 'choose' && `Hand ${game.mulligans === 0 ? '(7 Karten)' : `nach ${game.mulligans}. Mulligan (London: erst 7 ziehen, dann ${game.mulligans} unten ablegen)`}. `}
            {game.phase === 'bottom' && `Wähle ${game.mulligans} Karte(n), die unter die Bibliothek gelegt werden. `}
            {game.phase === 'playing' && `Im Spiel. `}
            {game.hand.length} Karten auf der Hand, davon {lands} Land/Länder · Bibliothek: {game.library.length}
          </p>
          <ul className="hand">
            {game.hand.map((c, i) => (
              <li key={`${c.id}-${i}`} className={selected.includes(i) ? 'is-selected' : ''}>
                <HoverCard card={c}><CardImage card={c} size="small" flip={false} /></HoverCard>
                {game.phase === 'bottom' && (
                  <label className="hand__pick"><input type="checkbox" checked={selected.includes(i)} onChange={() => toggle(i)} /> unten</label>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default function HandPanel() {
  const { activeDeck } = useDecks();
  const main = activeDeck.main;
  const cards = useMemo(() => main.flatMap((e) => Array.from({ length: e.qty }, () => e.card)), [main]);
  if (cards.length === 0) return <p className="muted empty">Das Main-Deck ist leer.</p>;
  return (
    <div className="analysis">
      <h4>Wahrscheinlichkeit</h4>
      <Probability main={main} />
      <h4>Starthand-Simulator</h4>
      <Simulator cards={cards} />
      {activeDeck.commander.length > 0 && <p className="muted small">Der Commander liegt in der Kommandozone und ist nicht in der Bibliothek.</p>}
    </div>
  );
}
