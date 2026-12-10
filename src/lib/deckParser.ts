import type { Card, CollectionIdentifier } from '../types/scryfall';
import type { Finish, Zone } from '../types/deck';
import { frontName } from './cardUtils';

export interface ParsedLine {
  qty: number;
  name: string;
  set?: string;
  collectorNumber?: string;
  finish: Finish;
  zone: Zone;
  /** Tags aus Archidekt-Kategorien (`[Ramp]`) */
  tags: string[];
  /** Originalzeile (für Fehlermeldungen) */
  raw: string;
}

export interface ParsedDeck {
  lines: ParsedLine[];
  /** Zeilen, die nicht als Karte erkannt wurden */
  unparsed: string[];
}

const HEADERS: Record<string, Zone> = {
  deck: 'main',
  main: 'main',
  maindeck: 'main',
  'main deck': 'main',
  mainboard: 'main',
  sideboard: 'side',
  side: 'side',
  companion: 'side',
  commander: 'commander',
  maybeboard: 'maybe',
  maybe: 'maybe',
};

const CARD_LINE =
  /^(?:SB:\s*)?(\d+)\s*x?\s+([^(\s].*?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9★\-]+))?)?\s*$/;

/** Archidekt-Standardkategorien (Kartentypen) sind keine eigenen Tags. */
const TYPE_CATEGORIES = new Set(['creature', 'land', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'battle', 'other', 'mainboard', 'main', 'maindeck']);
const CATEGORY_ZONE: Record<string, Zone> = { commander: 'commander', sideboard: 'side', maybeboard: 'maybe', companion: 'side' };

/**
 * Parst Decklisten: schlichter Text (`4 Lightning Bolt`, `4x Name (SET) 123`, `SB: 2 Name`),
 * Moxfield (`*F*`, `SIDEBOARD:`), MTGA (`About`/`Deck`/`Commander`/`Sideboard`, `///`) und
 * Archidekt (`1x Name (set) 12 [Ramp] ^Foil^`, `[Commander{top}]`).
 * Zonen: Überschriften oder Kategorien; ohne Überschriften trennt die erste Leerzeile nach Karten Main und Sideboard.
 */
export function parseDeckList(text: string): ParsedDeck {
  const rawLines = text.split(/\r?\n/).map((l) => l.trim());
  const isHeader = (l: string) => HEADERS[l.replace(/:$/, '').toLowerCase()] !== undefined || l.toLowerCase() === 'about';
  const hasHeaders = rawLines.some(isHeader);
  const lines: ParsedLine[] = [];
  const unparsed: string[] = [];
  let zone: Zone = 'main';
  let seenCard = false;
  let skipping = false; // MTGA "About"-Block (Deckname)

  for (const line of rawLines) {
    if (line === '') {
      skipping = false;
      if (!hasHeaders && seenCard && zone === 'main') zone = 'side';
      continue;
    }
    if (line.startsWith('//') || line.startsWith('#')) continue;
    if (line.toLowerCase() === 'about') { skipping = true; continue; }

    const header = HEADERS[line.replace(/:$/, '').toLowerCase()];
    if (header) {
      skipping = false;
      zone = header;
      continue;
    }
    if (skipping) continue;

    // Zusätze entfernen: [Kategorien], ^Marker^, *F*/*E*
    let work = line.replace(/\/\/\//g, '//');
    const cats: string[] = [];
    work = work.replace(/\s*\[([^\]]*)\]/g, (_m, c: string) => {
      cats.push(...c.split(',').map((x) => x.replace(/\{[^}]*\}/g, '').trim()).filter(Boolean));
      return '';
    });
    let finish: Finish = 'nonfoil';
    work = work.replace(/\s*\^([^^]*)\^/g, (_m, mark: string) => {
      if (/etched/i.test(mark)) finish = 'etched';
      else if (/foil/i.test(mark)) finish = 'foil';
      return '';
    });
    if (/\*[Ff]\*\s*$/.test(work)) finish = 'foil';
    else if (/\*[Ee]\*\s*$/.test(work)) finish = 'etched';
    work = work.replace(/\s*\*[FfEe]\*\s*$/, '').trim();

    const isSb = /^SB:/i.test(work);
    const m = CARD_LINE.exec(work);
    const qtyless = m ? null : /^[^\d(][^()]*$/.exec(work);
    if (!m && !qtyless) {
      unparsed.push(line);
      continue;
    }
    seenCard = true;

    let lineZone: Zone = isSb ? 'side' : zone;
    const tags: string[] = [];
    for (const c of cats) {
      const key = c.toLowerCase();
      const z = CATEGORY_ZONE[key];
      if (z) lineZone = z;
      else if (!TYPE_CATEGORIES.has(key)) tags.push(c);
    }

    if (m) {
      lines.push({
        qty: Math.max(1, parseInt(m[1] ?? '1', 10)),
        name: (m[2] ?? '').trim(),
        set: m[3]?.toLowerCase(),
        collectorNumber: m[4],
        finish,
        zone: lineZone,
        tags,
        raw: line,
      });
    } else {
      lines.push({ qty: 1, name: work, finish, zone: lineZone, tags, raw: line });
    }
  }
  return { lines: mergeLines(lines), unparsed };
}

function mergeLines(lines: ParsedLine[]): ParsedLine[] {
  const map = new Map<string, ParsedLine>();
  for (const l of lines) {
    const key = [l.zone, l.name.toLowerCase(), l.set ?? '', l.collectorNumber ?? '', l.finish].join('|');
    const prev = map.get(key);
    if (prev) {
      prev.qty += l.qty;
      prev.tags = [...new Set([...prev.tags, ...l.tags])];
    } else map.set(key, { ...l, tags: [...l.tags] });
  }
  return [...map.values()];
}

/* ------------------------------------------------------- Namens-Auflösung */

export function normalizeName(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*\/\/?\s*/g, ' // ')
    .toLowerCase()
    .trim();
}

export function identifierFor(line: ParsedLine): CollectionIdentifier {
  if (line.set && line.collectorNumber) {
    return { set: line.set, collector_number: line.collectorNumber };
  }
  return { name: line.name };
}

/** Findet die zur Zeile passende Karte in einer Antwortliste. */
export function matchCard(line: ParsedLine, cards: Card[]): Card | undefined {
  if (line.set && line.collectorNumber) {
    const exact = cards.find(
      (c) => c.set === line.set && c.collector_number.toLowerCase() === line.collectorNumber?.toLowerCase(),
    );
    if (exact) return exact;
  }
  const want = normalizeName(line.name);
  const wantFront = normalizeName(frontName(line.name));
  return cards.find((c) => {
    const have = normalizeName(c.name);
    return have === want || normalizeName(frontName(c.name)) === wantFront;
  });
}

/* ----------------------------------------------------------------- Export */

export interface ExportEntry {
  card: Card;
  qty: number;
  finish: Finish;
}

export interface ExportInput {
  main: ExportEntry[];
  side: ExportEntry[];
  commander: ExportEntry[];
  maybe?: ExportEntry[];
}

function exportLine(e: ExportEntry, withPrinting: boolean): string {
  const base = `${e.qty} ${e.card.name}`;
  const printing = withPrinting ? ` (${e.card.set.toUpperCase()}) ${e.card.collector_number}` : '';
  return base + printing + (e.finish === 'foil' ? ' *F*' : e.finish === 'etched' ? ' *E*' : '');
}

export function formatDeckList(deck: ExportInput, withPrinting = true): string {
  const section = (entries: ExportEntry[]) => entries.map((e) => exportLine(e, withPrinting));
  const blocks: string[] = [];
  if (deck.commander.length > 0) blocks.push(['Commander', ...section(deck.commander)].join('\n'));
  if (deck.main.length > 0) {
    const body = section(deck.main);
    blocks.push((deck.commander.length > 0 ? ['Deck', ...body] : body).join('\n'));
  }
  if (deck.side.length > 0) blocks.push(['Sideboard', ...section(deck.side)].join('\n'));
  if (deck.maybe && deck.maybe.length > 0) blocks.push(['Maybeboard', ...section(deck.maybe)].join('\n'));
  return blocks.join('\n\n');
}
