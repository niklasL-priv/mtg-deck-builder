import type { Deck, DeckEntry, Zone } from '../types/deck';
import type { Card } from '../types/scryfall';
import { frontName } from './cardUtils';
import { unitPrice } from './price';

export type ExportFormat = 'plain' | 'mtga' | 'mtgo' | 'csv';

export const EXPORT_FORMATS: { id: ExportFormat; label: string; ext: string; mime: string }[] = [
  { id: 'plain', label: 'Text (Moxfield/Archidekt-kompatibel)', ext: 'txt', mime: 'text/plain' },
  { id: 'mtga', label: 'MTG Arena', ext: 'txt', mime: 'text/plain' },
  { id: 'mtgo', label: 'MTGO (.dek)', ext: 'dek', mime: 'application/xml' },
  { id: 'csv', label: 'CSV mit Preisen', ext: 'csv', mime: 'text/csv' },
];

type ExportDeck = Pick<Deck, 'main' | 'side' | 'commander' | 'maybe'>;

const printing = (c: Card) => `(${c.set.toUpperCase()}) ${c.collector_number}`;

/** MTG Arena: Abschnitte Commander/Deck/Sideboard, Vorderseitenname (Arena erkennt Doppelkarten daran). */
export function exportMtga(deck: ExportDeck): string {
  const section = (title: string, list: DeckEntry[]) =>
    list.length === 0 ? null : [title, ...list.map((e) => `${e.qty} ${frontName(e.card.name)} ${printing(e.card)}`)].join('\n');
  return [section('Commander', deck.commander), section('Deck', deck.main), section('Sideboard', deck.side)].filter(Boolean).join('\n\n');
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** MTGO-Name: Split-Karten behalten beide Namen, sonst die Vorderseite. */
const mtgoName = (c: Card) => (c.layout === 'split' ? c.name : frontName(c.name));

/** MTGO .dek (XML). Commander gehören bei MTGO ins Sideboard; das Maybeboard wird nicht exportiert. */
export function exportMtgo(deck: ExportDeck): string {
  const row = (e: DeckEntry, side: boolean) => `  <Cards CatID="0" Quantity="${e.qty}" Sideboard="${side}" Name="${xmlEscape(mtgoName(e.card))}" />`;
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<Deck xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    '  <NetDeckID>0</NetDeckID>',
    '  <PreconstructedDeckID>0</PreconstructedDeckID>',
    ...deck.main.map((e) => row(e, false)),
    ...[...deck.side, ...deck.commander].map((e) => row(e, true)),
    '</Deck>',
  ].join('\n');
}

const csvCell = (v: string | number): string => {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const ZONE_LABEL: Record<Zone, string> = { commander: 'Commander', main: 'Main', side: 'Sideboard', maybe: 'Maybeboard' };

/** CSV mit Einzel- und Zeilenpreisen (Punkt als Dezimaltrenner, Komma als Trenner). */
export function exportCsv(deck: ExportDeck): string {
  const header = ['Zone', 'Count', 'Name', 'Edition', 'Collector Number', 'Finish', 'Unit Price EUR', 'Total EUR', 'Tags'];
  const rows: string[] = [];
  for (const zone of ['commander', 'main', 'side', 'maybe'] as Zone[]) {
    for (const e of deck[zone]) {
      const p = unitPrice(e.card, e.finish)?.value;
      rows.push([
        ZONE_LABEL[zone], e.qty, e.card.name, e.card.set.toUpperCase(), e.card.collector_number, e.finish,
        p === undefined ? '' : p.toFixed(2), p === undefined ? '' : ((Math.round(p * 100) * e.qty) / 100).toFixed(2), e.tags.join('; '),
      ].map(csvCell).join(','));
    }
  }
  return [header.join(','), ...rows].join('\n');
}
