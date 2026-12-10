import { memo, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { useCheapest } from '../hooks/useCheapest';
import { useCollection } from '../hooks/useCollection';
import { useDeckActions, useDecks } from '../hooks/useDecks';
import { usePriceHistory } from '../hooks/usePriceHistory';
import { availableFinishes, displayName, manaCost } from '../lib/cardUtils';
import { deckOwnership, nameKey } from '../lib/collection';
import { playedEntries } from '../lib/deckOps';
import { countCards, groupEntries, type GroupMode } from '../lib/deckStats';
import { diffSnapshots, type PriceChange } from '../lib/priceHistory';
import { templatesFor } from '../lib/tags';
import { formatEur, lineTotal, unitPrice } from '../lib/price';
import { isStale } from '../lib/pwa';
import type { ValidationResult, Violation } from '../lib/validation';
import type { DeckEntry, Finish, Zone } from '../types/deck';
import { CardImage } from './CardImage';
import { ContextMenu, useMenuState, type MenuItem } from './ContextMenu';
import { HoverCard } from './HoverCard';
import { Icon } from './Icon';
import { ManaCost } from './ManaCost';
import { PrintPicker } from './PrintPicker';
import { useToast } from './Toast';

const ZONE_LABEL: Record<Zone, string> = { main: 'Main Deck', side: 'Sideboard', commander: 'Commander', maybe: 'Maybeboard' };
const ZONE_SHORT: Record<Zone, string> = { main: 'Main', side: 'Side', commander: 'Commander', maybe: 'Maybe' };
const FINISH_LABEL: Record<Finish, string> = { nonfoil: 'Normal', foil: 'Foil', etched: 'Etched' };
const DND_TYPE = 'application/x-mtg-entry';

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


function severityOf(vs: Violation[]): 'err' | 'warn' | null {
  if (vs.some((v) => v.severity === 'error')) return 'err';
  return vs.length > 0 ? 'warn' : null;
}

/** Kleiner farbiger Punkt mit Tooltip statt rotem Text. */
function ViolationDot({ vs }: { vs: Violation[] }) {
  const sev = severityOf(vs);
  if (!sev) return null;
  const text = vs.map((v) => v.message).join('\n');
  return <span className={`dot dot--${sev}`} role="img" title={text} aria-label={text} />;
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
        <span key={t} className="pill pill--accent">{t}<button type="button" aria-label={`Tag ${t} entfernen`} onClick={() => setTags(zone, entry.card.id, entry.tags.filter((x) => x !== t))}><Icon name="x" className="icon--sm" /></button></span>
      ))}
      <input
        type="text" list={listId} value={text} placeholder="Tag + Enter" aria-label={`Tag für ${entry.card.name} hinzufügen`} autoFocus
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
        ? <span className="pill pill--ok" title={`Du besitzt ${own.have}, benötigt ${own.need}`}>vorhanden</span>
        : <span className="pill pill--err" title={`Du besitzt ${own.have}, benötigt ${own.need}`}>fehlt {own.need - own.have}</span>)}
      {chg && <span className={`chg ${chg.delta > 0 ? 'chg--up' : 'chg--down'} num`} title={`${formatEur(chg.from)} → ${formatEur(chg.to)} seit letztem Preisstand`}>{chg.delta > 0 ? '▲' : '▼'} {formatEur(Math.abs(chg.delta))}</span>}
    </span>
  );
}

/** Aktionen je Eintrag – gleiche Liste für Rechtsklick/langes Drücken und das „…“-Symbol. */
function useEntryActions(entry: DeckEntry, ctx: RowCtx, onTag: () => void) {
  const { setQty, removeCard, setFinish, moveCard, undo } = useDeckActions();
  const toast = useToast();
  const { zone } = ctx;
  const { card } = entry;
  const remove = () => {
    removeCard(zone, card.id);
    toast.show(`${displayName(card)} entfernt`, { action: { label: 'Rückgängig', run: undo } });
  };
  const finishes = availableFinishes(card);
  const options = finishes.includes(entry.finish) ? finishes : [entry.finish, ...finishes];
  const cm = card.purchase_uris?.cardmarket;
  const items: MenuItem[] = [
    ...(['main', 'side', 'maybe', 'commander'] as Zone[]).filter((z) => z !== zone).map((z): MenuItem => ({ label: `In ${ZONE_SHORT[z]} verschieben`, icon: 'swap', onSelect: () => moveCard(zone, z, card.id) })),
    'sep',
    { label: 'Druck wählen …', icon: 'layers', onSelect: () => ctx.onPrint(zone, entry) },
    { label: 'Tag hinzufügen', icon: 'tag', onSelect: onTag },
    { label: 'Günstigste Version', icon: 'refresh', disabled: ctx.busy, onSelect: () => ctx.onCheapest(zone, entry) },
    ...(options.length > 1 ? options.map((f): MenuItem => ({ label: `Finish: ${FINISH_LABEL[f]}`, checked: f === entry.finish, onSelect: () => setFinish(zone, card.id, f) })) : []),
    ...(cm ? [{ label: 'Bei Cardmarket ansehen', icon: 'external', onSelect: () => window.open(cm, '_blank', 'noopener,noreferrer') } as MenuItem] : []),
    'sep',
    { label: 'Entfernen', icon: 'trash', danger: true, onSelect: remove },
  ];
  return { items, remove, setQty };
}

function useBump(entry: DeckEntry): boolean {
  const prev = useRef(entry.qty);
  const [bump, setBump] = useState(() => Date.now() - entry.fetchedAt < 1200);
  useEffect(() => {
    if (entry.qty > prev.current) setBump(true);
    prev.current = entry.qty;
  }, [entry.qty]);
  useEffect(() => { if (!bump) return; const t = setTimeout(() => setBump(false), 700); return () => clearTimeout(t); }, [bump]);
  return bump;
}

function DeckRowImpl({ entry, ctx }: { entry: DeckEntry; ctx: RowCtx }) {
  const [tagging, setTagging] = useState(false);
  const menu = useMenuState();
  const { items, remove, setQty } = useEntryActions(entry, ctx, () => setTagging(true));
  const bump = useBump(entry);
  const { zone } = ctx;
  const { card } = entry;
  const price = unitPrice(card, entry.finish);
  const vs = ctx.violations(card.id);
  const fallback = price && ((entry.finish === 'nonfoil' && price.source === 'eur_foil') || (entry.finish === 'etched'));

  return (
    <li className={`row ${bump ? 'is-bump' : ''}`} {...dragProps(zone, card.id)} {...menu.triggers}>
      <span className="row__num num" aria-hidden="true">{entry.qty}</span>
      <span className="row__name">
        <HoverCard card={card} className="row__title">
          <span tabIndex={0} title={`${card.set_name} #${card.collector_number}${entry.finish !== 'nonfoil' ? ` · ${FINISH_LABEL[entry.finish]}` : ''}`}
            aria-label={`${displayName(card)}, ${entry.qty}×. Plus und Minus ändern die Anzahl, Entf entfernt.`}
            onKeyDown={(e) => qtyKeys(e, () => setQty(zone, card.id, entry.qty + 1), () => setQty(zone, card.id, entry.qty - 1), remove)}>{displayName(card)}</span>
        </HoverCard>
        <ViolationDot vs={vs} />
        {entry.finish !== 'nonfoil' && <span className="pill">{FINISH_LABEL[entry.finish]}</span>}
        {entry.tags.slice(0, 2).map((t) => <span key={t} className="pill pill--accent">{t}</span>)}
        <Badges card={card} ctx={ctx} />
      </span>
      <span className="row__cost"><ManaCost cost={manaCost(card)} /></span>
      <span className="row__trail">
        <span className="stepper">
          <button type="button" onClick={() => setQty(zone, card.id, entry.qty - 1)} aria-label={`Eine Kopie ${card.name} entfernen`}><Icon name="minus" /></button>
          <output className="num" aria-label="Anzahl">{entry.qty}</output>
          <button type="button" onClick={() => setQty(zone, card.id, entry.qty + 1)} aria-label={`Eine Kopie ${card.name} hinzufügen`}><Icon name="plus" /></button>
        </span>
        <span className="row__price num muted" title={fallback ? 'Ersatzpreis: Foil-/Normalpreis, da für diesen Finish kein EUR-Preis existiert' : undefined}>
        {price ? formatEur(lineTotal(entry)) : <span className="noprice">kein Preis</span>}
        {fallback && <sup>*</sup>}
        {isStale(entry.fetchedAt) && <span className="stale" title="Preis älter als 7 Tage" aria-label="Preis veraltet"> ⏱</span>}
        </span>
      </span>
      <button type="button" className="btn btn--icon row__more" aria-label={`Aktionen für ${card.name}`} aria-haspopup="menu"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menu.open(r.right - 200, r.bottom + 2); }}><Icon name="more" /></button>
      {tagging && <div className="row__tags"><TagEditor zone={zone} entry={entry} allTags={ctx.allTags} /></div>}
      {menu.at && <ContextMenu at={menu.at} items={items} onClose={menu.close} label={`Aktionen für ${card.name}`} />}
    </li>
  );
}

function VisualCardImpl({ entry, ctx }: { entry: DeckEntry; ctx: RowCtx }) {
  const menu = useMenuState();
  const { items, remove, setQty } = useEntryActions(entry, ctx, () => undefined);
  const { zone } = ctx;
  const { card } = entry;
  const vs = ctx.violations(card.id);
  const sev = severityOf(vs);
  return (
    <li className={`vcard ${sev ? `vcard--${sev}` : ''}`} {...dragProps(zone, card.id)} {...menu.triggers}>
      <HoverCard card={card}>
        <CardImage card={card} size="small" flip={false} />
      </HoverCard>
      <span className="vcard__qty num" aria-label={`${entry.qty} Kopien`}>{entry.qty}</span>
      {sev && <span className="vcard__dot"><ViolationDot vs={vs} /></span>}
      <span className="vcard__ctrl stepper">
        <button type="button" aria-label={`Eine Kopie ${card.name} entfernen`} onClick={() => setQty(zone, card.id, entry.qty - 1)}><Icon name="minus" /></button>
        <button type="button" aria-label={`Eine Kopie ${card.name} hinzufügen`} onClick={() => setQty(zone, card.id, entry.qty + 1)}><Icon name="plus" /></button>
        <button type="button" aria-label={`Aktionen für ${card.name}`} aria-haspopup="menu" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menu.open(r.left, r.bottom + 2); }}><Icon name="more" /></button>
      </span>
      <span className="sr-only">{displayName(card)}<button type="button" onClick={remove}>entfernen</button></span>
      {menu.at && <ContextMenu at={menu.at} items={items} onClose={menu.close} label={`Aktionen für ${card.name}`} />}
    </li>
  );
}

function TextLineImpl({ entry, ctx }: { entry: DeckEntry; ctx: RowCtx }) {
  const { removeCard, setQty } = useDeckActions();
  const vs = ctx.violations(entry.card.id);
  return (
    <li className="textline" {...dragProps(ctx.zone, entry.card.id)}>
      <span className="textline__qty num">{entry.qty}</span>{' '}
      <HoverCard card={entry.card}><span tabIndex={0} onKeyDown={(e) => qtyKeys(e, () => setQty(ctx.zone, entry.card.id, entry.qty + 1), () => setQty(ctx.zone, entry.card.id, entry.qty - 1), () => removeCard(ctx.zone, entry.card.id))}>{displayName(entry.card)}</span></HoverCard>
      {entry.finish !== 'nonfoil' && <span className="muted small"> {FINISH_LABEL[entry.finish]}</span>} <ViolationDot vs={vs} />
    </li>
  );
}

const DeckRow = memo(DeckRowImpl, sameRow);
const VisualCard = memo(VisualCardImpl, sameRow);
const TextLine = memo(TextLineImpl, sameRow);

export type ListView = 'list' | 'visual' | 'text';

interface Props {
  validation: ValidationResult;
  view: ListView;
  grouping: GroupMode;
}

export function DeckList({ validation, view, grouping }: Props) {
  const { activeDeck, moveCard } = useDecks();
  const { forEntry } = useCheapest();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ zone: Zone; entry: DeckEntry } | null>(null);
  const [dropZone, setDropZone] = useState<Zone | null>(null);
  const [collapsed, setCollapsed] = useState<Partial<Record<Zone, boolean>>>({});
  const collection = useCollection();
  const history = usePriceHistory().get(activeDeck.id);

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
    toast.show(`Suche Drucke von ${entry.card.name} …`, { ms: 2000 });
    try {
      const r = await forEntry(zone, entry);
      if (r.kind === 'replaced') toast.show(`${entry.card.name}: auf ${r.to.set_name} (${r.to.set.toUpperCase()}) umgestellt${r.saving > 0 ? `, spart ${formatEur(r.saving)}` : ''}`);
      else if (r.kind === 'already') toast.show(`${entry.card.name}: bereits die günstigste Version`);
      else if (r.kind === 'noPrice') toast.show(`${entry.card.name}: kein Druck mit Preis gefunden`, { kind: 'error' });
      else toast.show(r.message, { kind: 'error' });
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
      /* ungültige Drag-Daten ignorieren */
    }
  };

  return (
    <section className="decklist" aria-label="Deckliste">
      {zones.map((zone) => {
        const entries = activeDeck[zone];
        const open = !collapsed[zone];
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
            className={`zone ${dropZone === zone ? 'zone--drop' : ''}`}
            onDragOver={(e) => { if (e.dataTransfer.types.includes(DND_TYPE)) { e.preventDefault(); setDropZone(zone); } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropZone(null); }}
            onDrop={(e) => onDrop(zone, e)}
          >
            <h3 className="zone__head">
              <button type="button" className="zone__toggle" aria-expanded={open} onClick={() => setCollapsed((c) => ({ ...c, [zone]: open }))}>
                <Icon name="chevronRight" className={`zone__chev ${open ? 'is-open' : ''}`} />
                <span>{ZONE_LABEL[zone]}</span>
                <span className="muted num">{countCards(entries)}</span>
                {zone === 'maybe' && <span className="muted small">zählt nicht zum Deck</span>}
              </button>
            </h3>
            {open && (entries.length === 0 ? (
              <p className="muted small zone__empty">
                {zone === 'main' ? 'Noch keine Karten – suche oben nach einer Karte oder importiere eine Liste.'
                  : zone === 'commander' ? 'Noch kein Commander. Über das Kontextmenü oder im Kartendetail setzen.'
                  : 'Leer – Karten per Drag & Drop oder Kontextmenü hierher legen.'}
              </p>
            ) : (
              groups.map((g) => (
                <div key={g.group} className="group">
                  <h4 className="group__head">{g.label} <span className="num">{g.count}</span></h4>
                  <ul className={view === 'visual' ? 'vstack' : view === 'text' ? 'textlist' : 'rows'}>
                    {g.entries.map((e) =>
                      view === 'visual' ? <VisualCard key={e.card.id} entry={e} ctx={ctx} />
                      : view === 'text' ? <TextLine key={e.card.id} entry={e} ctx={ctx} />
                      : <DeckRow key={e.card.id} entry={e} ctx={ctx} />,
                    )}
                  </ul>
                </div>
              ))
            ))}
          </div>
        );
      })}
      {picker && <PrintPicker zone={picker.zone} entry={picker.entry} onClose={() => setPicker(null)} />}
    </section>
  );
}
