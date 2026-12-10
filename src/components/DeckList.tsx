import { memo, useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
import { useCheapest } from '../hooks/useCheapest';
import { useCollection } from '../hooks/useCollection';
import { useDeckActions, useDecks } from '../hooks/useDecks';
import { usePriceHistory } from '../hooks/usePriceHistory';
import { usePersistentState } from '../hooks/usePersistentState';
import { availableFinishes, displayName, manaCost } from '../lib/cardUtils';
import { deckOwnership, nameKey } from '../lib/collection';
import { playedEntries } from '../lib/deckOps';
import { countCards, groupEntries, type GroupMode } from '../lib/deckStats';
import { diffSnapshots, type PriceChange } from '../lib/priceHistory';
import { templatesFor } from '../lib/tags';
import { formatEur, lineTotal, unitPrice } from '../lib/price';
import type { ValidationResult, Violation } from '../lib/validation';
import type { DeckEntry, Finish, Zone } from '../types/deck';
import { CardImage } from './CardImage';
import { isStale } from '../lib/pwa';
import { HoverCard } from './HoverCard';
import { PrintPicker } from './PrintPicker';

const ZONE_LABEL: Record<Zone, string> = { main: 'Main Deck', side: 'Sideboard', commander: 'Commander', maybe: 'Maybeboard' };
const FINISH_LABEL: Record<Finish, string> = { nonfoil: 'Normal', foil: 'Foil', etched: 'Etched' };
const VIEWS = ['list', 'visual', 'text'] as const;
const GROUPS = ['type', 'cmc', 'color', 'tag'] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { list: 'Liste', visual: 'Visuell', text: 'Text' };
const GROUP_LABEL_UI: Record<GroupMode, string> = { type: 'Typ', cmc: 'Manawert', color: 'Farbe', tag: 'Tag' };
const DND_TYPE = 'application/x-mtg-entry';

const plainMana = (cost: string) => cost.replace(/\{([^}]+)\}/g, '$1 ').trim();

interface RowCtx {
  zone: Zone;
  busy: boolean;
  violations: (cardId: string) => Violation[];
  onPrint: (zone: Zone, entry: DeckEntry) => void;
  onCheapest: (zone: Zone, entry: DeckEntry) => void;
  allTags: string[];
  /** Anzahl vorhanden/benötigt je Kartenname; undefined, wenn keine Sammlung gepflegt wird */
  ownership: Map<string, { have: number; need: number }> | null;
  changes: Map<string, PriceChange>;
}

/** Zeilen nur neu rendern, wenn sich ihre eigenen Daten geändert haben (250 Einträge ohne Ruckeln). */
function sameRow(a: { entry: DeckEntry; ctx: RowCtx }, b: { entry: DeckEntry; ctx: RowCtx }): boolean {
  if (a.entry !== b.entry) return false;
  const x = a.ctx;
  const y = b.ctx;
  if (x.zone !== y.zone || x.busy !== y.busy) return false;
  const key = nameKey(a.entry.card.name);
  const ox = x.ownership?.get(key);
  const oy = y.ownership?.get(key);
  if (ox?.have !== oy?.have || ox?.need !== oy?.need) return false;
  if (x.changes.get(a.entry.card.name)?.delta !== y.changes.get(a.entry.card.name)?.delta) return false;
  const msg = (c: RowCtx) => c.violations(a.entry.card.id).map((v) => `${v.severity}:${v.message}`).join('|');
  if (msg(x) !== msg(y)) return false;
  return x.allTags.length === y.allTags.length && x.allTags.every((t, i) => t === y.allTags[i]);
}

function severityClass(vs: Violation[]): string {
  if (vs.some((v) => v.severity === 'error')) return 'row--error';
  return vs.length > 0 ? 'row--warning' : '';
}

function ViolationMark({ vs }: { vs: Violation[] }) {
  if (vs.length === 0) return null;
  const text = vs.map((v) => v.message).join('\n');
  return <span className="vmark" title={text} role="img" aria-label={text}>{vs.some((v) => v.severity === 'error') ? '⚠' : '!'}</span>;
}

function qtyKeys(e: KeyboardEvent, inc: () => void, dec: () => void, del: () => void) {
  if (e.key === '+' || e.key === '=') { e.preventDefault(); inc(); }
  else if (e.key === '-') { e.preventDefault(); dec(); }
  else if (e.key === 'Delete') { e.preventDefault(); del(); }
}

function dragProps(zone: Zone, cardId: string) {
  return {
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(DND_TYPE, JSON.stringify({ zone, cardId }));
      e.dataTransfer.effectAllowed = 'move';
    },
  };
}

function TagEditor({ zone, entry, allTags }: { zone: Zone; entry: DeckEntry; allTags: string[] }) {
  const { setTags } = useDeckActions();
  const [text, setText] = useState('');
  const listId = `tags-${entry.card.id}`;
  const add = () => {
    const t = text.trim();
    if (t && !entry.tags.some((x) => x.toLowerCase() === t.toLowerCase())) setTags(zone, entry.card.id, [...entry.tags, t]);
    setText('');
  };
  return (
    <div className="tageditor">
      {entry.tags.map((t) => (
        <span key={t} className="tag">{t}<button type="button" aria-label={`Tag ${t} entfernen`} onClick={() => setTags(zone, entry.card.id, entry.tags.filter((x) => x !== t))}>×</button></span>
      ))}
      <input
        list={listId} value={text} placeholder="Tag + Enter" aria-label={`Tag für ${entry.card.name} hinzufügen`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        onBlur={add}
      />
      <datalist id={listId}>{allTags.map((t) => <option key={t} value={t} />)}</datalist>
    </div>
  );
}

function Badges({ card, ctx }: { card: DeckEntry['card']; ctx: RowCtx }) {
  const own = ctx.ownership?.get(nameKey(card.name));
  const chg = ctx.changes.get(card.name);
  if (!own && !chg) return null;
  return (
    <span className="badges">
      {own && (own.have >= own.need
        ? <span className="own own--ok" title={`Du besitzt ${own.have}, benötigt ${own.need}`}>✓ vorhanden</span>
        : <span className="own own--miss" title={`Du besitzt ${own.have}, benötigt ${own.need}`}>fehlt {own.need - own.have}</span>)}
      {chg && <span className={`chg ${chg.delta > 0 ? 'chg--up' : 'chg--down'}`} title={`${formatEur(chg.from)} → ${formatEur(chg.to)} seit letztem Preisstand`}>{chg.delta > 0 ? '▲' : '▼'} {formatEur(Math.abs(chg.delta))}</span>}
    </span>
  );
}

function DeckRowImpl({ entry, ctx }: { entry: DeckEntry; ctx: RowCtx }) {
  const { setQty, removeCard, setFinish, moveCard } = useDeckActions();
  const [tagging, setTagging] = useState(false);
  const { zone } = ctx;
  const { card } = entry;
  const price = unitPrice(card, entry.finish);
  const total = lineTotal(entry);
  const cm = card.purchase_uris?.cardmarket;
  const vs = ctx.violations(card.id);
  const finishes = availableFinishes(card);
  const options = finishes.includes(entry.finish) ? finishes : [entry.finish, ...finishes];
  const fallback = price && ((entry.finish === 'nonfoil' && price.source === 'eur_foil') || (entry.finish === 'etched'));

  return (
    <li className={`row ${severityClass(vs)}`} {...dragProps(zone, card.id)}>
      <span className="row__qty">
        <button type="button" onClick={() => setQty(zone, card.id, entry.qty - 1)} aria-label={`Eine Kopie ${card.name} entfernen`}>−</button>
        <span aria-label="Anzahl">{entry.qty}</span>
        <button type="button" onClick={() => setQty(zone, card.id, entry.qty + 1)} aria-label={`Eine Kopie ${card.name} hinzufügen`}>+</button>
      </span>
      <span className="row__name">
        <HoverCard card={card} className="row__title"><span tabIndex={0} title={displayName(card) !== card.name ? card.name : undefined} aria-label={`${displayName(card)}, ${entry.qty}×. Plus und Minus ändern die Anzahl, Entf entfernt.`} onKeyDown={(e) => qtyKeys(e, () => setQty(zone, card.id, entry.qty + 1), () => setQty(zone, card.id, entry.qty - 1), () => removeCard(zone, card.id))}>{displayName(card)}</span> <ViolationMark vs={vs} /></HoverCard>
        <small className="muted">{card.set.toUpperCase()} #{card.collector_number} · {plainMana(manaCost(card))}</small>
        <Badges card={card} ctx={ctx} />
        {entry.tags.length > 0 && !tagging && <span className="tags">{entry.tags.map((t) => <span key={t} className="tag">{t}</span>)}</span>}
      </span>
      {options.length > 1 ? (
        <select className="row__finish" aria-label={`Finish von ${card.name}`} value={entry.finish} onChange={(e) => setFinish(zone, card.id, e.target.value as Finish)}>
          {options.map((f) => <option key={f} value={f}>{FINISH_LABEL[f]}</option>)}
        </select>
      ) : <span className="row__finish muted small">{FINISH_LABEL[options[0] ?? 'nonfoil']}</span>}
      <span className="row__price" title={fallback ? 'Ersatzpreis: Foil-/Normalpreis, da für diesen Finish kein EUR-Preis existiert' : undefined}>
        {price ? formatEur(price.value) : <span className="noprice">kein Preis</span>}
        {fallback && <sup>*</sup>}
        {isStale(entry.fetchedAt) && <span className="stale" title="Preis älter als 7 Tage" aria-label="Preis veraltet"> ⏱</span>}
      </span>
      <span className="row__total">{formatEur(total)}</span>
      <span className="row__actions">
        <button type="button" title="Druck/Edition wählen" onClick={() => ctx.onPrint(zone, entry)}>Druck</button>
        <button type="button" title="Tags" aria-pressed={tagging} onClick={() => setTagging((t) => !t)}>Tags</button>
        <select aria-label={`${card.name} verschieben nach`} value="" onChange={(e) => e.target.value && moveCard(zone, e.target.value as Zone, card.id)}>
          <option value="">Verschieben …</option>
          {(['main', 'side', 'maybe', 'commander'] as Zone[]).filter((z) => z !== zone).map((z) => <option key={z} value={z}>→ {ZONE_LABEL[z]}</option>)}
        </select>
        <button type="button" title="Günstigste Version" disabled={ctx.busy} onClick={() => ctx.onCheapest(zone, entry)}>€↓</button>
        {cm && <a href={cm} target="_blank" rel="noopener noreferrer" title="Cardmarket" aria-label={`${card.name} bei Cardmarket`}>↗</a>}
        <button type="button" className="danger" title="Entfernen" aria-label={`${card.name} entfernen`} onClick={() => removeCard(zone, card.id)}>✕</button>
      </span>
      {tagging && <div className="row__tags"><TagEditor zone={zone} entry={entry} allTags={ctx.allTags} /></div>}
    </li>
  );
}

function VisualCardImpl({ entry, ctx }: { entry: DeckEntry; ctx: RowCtx }) {
  const { setQty, removeCard } = useDeckActions();
  const { zone } = ctx;
  const { card } = entry;
  const vs = ctx.violations(card.id);
  return (
    <li className={`vcard ${severityClass(vs)}`} {...dragProps(zone, card.id)}>
      <HoverCard card={card}>
        <CardImage card={card} size="small" flip={false} />
      </HoverCard>
      <span className="vcard__strip">
        <span className="vcard__qty">×{entry.qty}</span>
        <ViolationMark vs={vs} />
        <span className="vcard__ctrl">
          <button type="button" aria-label={`Eine Kopie ${card.name} entfernen`} onClick={() => setQty(zone, card.id, entry.qty - 1)}>−</button>
          <button type="button" aria-label={`Eine Kopie ${card.name} hinzufügen`} onClick={() => setQty(zone, card.id, entry.qty + 1)}>+</button>
          <button type="button" aria-label={`${card.name} entfernen`} onClick={() => removeCard(zone, card.id)}>✕</button>
          <button type="button" aria-label={`Druck von ${card.name} wählen`} onClick={() => ctx.onPrint(zone, entry)}>⚙</button>
        </span>
      </span>
    </li>
  );
}

function TextLineImpl({ entry, ctx }: { entry: DeckEntry; ctx: RowCtx }) {
  const { setQty, removeCard } = useDeckActions();
  const vs = ctx.violations(entry.card.id);
  return (
    <li className={`textline ${severityClass(vs)}`} {...dragProps(ctx.zone, entry.card.id)}>
      <span className="textline__qty">{entry.qty}</span>{' '}
      <HoverCard card={entry.card}><span tabIndex={0} onKeyDown={(e) => qtyKeys(e, () => setQty(ctx.zone, entry.card.id, entry.qty + 1), () => setQty(ctx.zone, entry.card.id, entry.qty - 1), () => removeCard(ctx.zone, entry.card.id))}>{displayName(entry.card)}</span></HoverCard>
      {entry.finish !== 'nonfoil' && <span className="muted small"> *{entry.finish === 'foil' ? 'F' : 'E'}*</span>} <ViolationMark vs={vs} />
    </li>
  );
}

const DeckRow = memo(DeckRowImpl, sameRow);
const VisualCard = memo(VisualCardImpl, sameRow);
const TextLine = memo(TextLineImpl, sameRow);

interface Props {
  validation: ValidationResult;
}

export function DeckList({ validation }: Props) {
  const { activeDeck, moveCard } = useDecks();
  const { forEntry } = useCheapest();
  const [view, setView] = usePersistentState<View>('mtg.ui.view', 'list', VIEWS);
  const [grouping, setGrouping] = usePersistentState<GroupMode>('mtg.ui.group', 'type', GROUPS);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ zone: Zone; entry: DeckEntry } | null>(null);
  const [dropZone, setDropZone] = useState<Zone | null>(null);
  const collection = useCollection();
  const history = usePriceHistory().get(activeDeck.id);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  const allTags = useMemo(
    () => [...new Set([
      ...[...activeDeck.main, ...activeDeck.side, ...activeDeck.commander, ...activeDeck.maybe].flatMap((e) => e.tags),
      ...templatesFor(activeDeck.format).map((t) => t.tag), // Vorlagen-Tags für Commander
    ])].sort(),
    [activeDeck],
  );

  const ownership = useMemo(() => {
    if (collection.items.length === 0) return null;
    return new Map(deckOwnership(playedEntries(activeDeck).filter((e) => e.qty > 0), collection.owned).map((m) => [nameKey(m.name), { have: m.have, need: m.need }]));
  }, [activeDeck, collection.items.length, collection.owned]);
  const changes = useMemo(() => {
    const last = history[history.length - 1];
    const prev = history[history.length - 2];
    return new Map((last && prev ? diffSnapshots(prev, last, 999) : []).map((c) => [c.name, c]));
  }, [history]);

  const cheapest = async (zone: Zone, entry: DeckEntry) => {
    setBusyId(entry.card.id);
    setNotice({ text: `Suche Drucke von ${entry.card.name} …`, error: false });
    try {
      const r = await forEntry(zone, entry);
      if (r.kind === 'replaced') setNotice({ text: `${entry.card.name}: auf ${r.to.set_name} (${r.to.set.toUpperCase()}) umgestellt${r.saving > 0 ? `, spart ${formatEur(r.saving)}` : ''}.`, error: false });
      else if (r.kind === 'already') setNotice({ text: `${entry.card.name}: bereits die günstigste Version.`, error: false });
      else if (r.kind === 'noPrice') setNotice({ text: `${entry.card.name}: kein Druck mit Preis gefunden.`, error: true });
      else setNotice({ text: r.message, error: true });
    } finally {
      setBusyId(null);
    }
  };

  const commanderFormat = activeDeck.format === 'commander';
  const zones: Zone[] = (['commander', 'main', 'side', 'maybe'] as Zone[]).filter((z) => {
    if (z === 'commander') return commanderFormat || activeDeck.commander.length > 0;
    if (z === 'side') return !commanderFormat || activeDeck.side.length > 0;
    return true;
  });

  const onDrop = (zone: Zone, e: DragEvent) => {
    e.preventDefault();
    setDropZone(null);
    const raw = e.dataTransfer.getData(DND_TYPE);
    if (!raw) return;
    try {
      const { zone: from, cardId } = JSON.parse(raw) as { zone: Zone; cardId: string };
      if (from !== zone) moveCard(from, zone, cardId);
    } catch {
      /* fremdes Drag-Objekt */
    }
  };

  return (
    <section className="decklist" aria-label="Deckliste">
      <div className="decklist__toolbar">
        <div className="tabs tabs--small tabs--visible" role="group" aria-label="Ansicht">
          {VIEWS.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{VIEW_LABEL[v]}</button>
          ))}
        </div>
        <label className="inline">Gruppieren
          <select value={grouping} onChange={(e) => setGrouping(e.target.value as GroupMode)}>
            {GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL_UI[g]}</option>)}
          </select>
        </label>
      </div>
      {notice && <p className={`notice ${notice.error ? 'notice--error' : ''}`} role="status">{notice.text}</p>}

      {zones.map((zone) => {
        const entries = activeDeck[zone];
        const ctx: RowCtx = {
          zone, busy: busyId !== null, allTags, ownership, changes,
          violations: (id) => validation.byCard.get(id) ?? [],
          onPrint: (z, entry) => setPicker({ zone: z, entry }),
          onCheapest: cheapest,
        };
        const groups = groupEntries(entries, grouping);
        return (
          <div
            key={zone}
            className={`zone ${dropZone === zone ? 'zone--drop' : ''} ${zone === 'maybe' ? 'zone--maybe' : ''}`}
            onDragOver={(e) => { if (e.dataTransfer.types.includes(DND_TYPE)) { e.preventDefault(); setDropZone(zone); } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropZone(null); }}
            onDrop={(e) => onDrop(zone, e)}
          >
            <h3>{ZONE_LABEL[zone]} <span className="muted">({countCards(entries)}){zone === 'maybe' ? ' · zählt nicht zum Deck' : ''}</span></h3>
            {entries.length === 0 ? (
              <p className="muted empty">
                {zone === 'main' ? 'Noch keine Karten. Füge Karten über die Suche hinzu, importiere eine Liste oder ziehe Karten hierher.'
                  : zone === 'commander' ? 'Noch kein Commander. Über „Verschieben“ oder „+ Commander“ im Kartenfenster setzen.'
                  : 'Leer – Karten per Drag & Drop oder „Verschieben“ hierher legen.'}
              </p>
            ) : (
              groups.map((g) => (
                <div key={g.group} className="group">
                  <h4>{g.label} <span className="muted">({g.count})</span></h4>
                  <ul className={view === 'visual' ? 'vstack' : view === 'text' ? 'textlist' : ''}>
                    {g.entries.map((e) =>
                      view === 'visual' ? <VisualCard key={e.card.id} entry={e} ctx={ctx} />
                      : view === 'text' ? <TextLine key={e.card.id} entry={e} ctx={ctx} />
                      : <DeckRow key={e.card.id} entry={e} ctx={ctx} />,
                    )}
                  </ul>
                </div>
              ))
            )}
          </div>
        );
      })}
      {picker && <PrintPicker zone={picker.zone} entry={picker.entry} onClose={() => setPicker(null)} />}
    </section>
  );
}
