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
  /^(?:SB:\s*)?(\d+)\s*x?\s+([^(\s].*?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9★\-]+))?)?(?:\s+\*[FfEe]\*)?\s*$/;

/**
 * Parst Decklisten (`4 Lightning Bolt`, `4x Name (SET) 123`, `SB: 2 Name`).
 * Zonen: Überschriften (`Sideboard`, `Commander`, `Deck`) oder – wenn keine Überschriften
 * vorkommen – die erste Leerzeile nach Karten trennt Main und Sideboard.
 */
export function parseDeckList(text: string): ParsedDeck {
  const rawLines = text.split(/\r?\n/).map((l) => l.trim());
  const hasHeaders = rawLines.some((l) => HEADERS[l.replace(/:$/, '').toLowerCase()] !== undefined);
  const lines: ParsedLine[] = [];
  const unparsed: string[] = [];
  let zone: Zone = 'main';
  let seenCard = false;

  for (const line of rawLines) {
    if (line === '') {
      if (!hasHeaders && seenCard && zone === 'main') zone = 'side';
      continue;
    }
    if (line.startsWith('//') || line.startsWith('#')) continue;

    const header = HEADERS[line.replace(/:$/, '').toLowerCase()];
    if (header) {
      zone = header;
      continue;
    }

    const isSb = /^SB:/i.test(line);
    const m = CARD_LINE.exec(line);
    const qtyless = m ? null : /^[^\d(][^()]*$/.exec(line);
    if (!m && !qtyless) {
      unparsed.push(line);
      continue;
    }
    const finish: Finish = /\*[Ff]\*\s*$/.test(line) ? 'foil' : /\*[Ee]\*\s*$/.test(line) ? 'etched' : 'nonfoil';
    seenCard = true;
    const lineZone: Zone = isSb ? 'side' : zone;
    if (m) {
      lines.push({
        qty: Math.max(1, parseInt(m[1] ?? '1', 10)),
        name: (m[2] ?? '').trim(),
        set: m[3]?.toLowerCase(),
        collectorNumber: m[4],
        finish,
        zone: lineZone,
        raw: line,
      });
    } else {
      lines.push({ qty: 1, name: line, finish: 'nonfoil', zone: lineZone, raw: line });
    }
  }
  return { lines: mergeLines(lines), unparsed };
}

function mergeLines(lines: ParsedLine[]): ParsedLine[] {
  const map = new Map<string, ParsedLine>();
  for (const l of lines) {
    const key = [l.zone, l.name.toLowerCase(), l.set ?? '', l.collectorNumber ?? '', l.finish].join('|');
    const prev = map.get(key);
    if (prev) prev.qty += l.qty;
    else map.set(key, { ...l });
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
