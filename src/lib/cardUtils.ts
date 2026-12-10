import type { Card, CardFace, CardRules, ImageUris } from '../types/scryfall';

/** Bild-URIs je Seite. Doppelseitige Karten haben `image_uris` nur an den Faces. */
export function faceImages(card: Card): ImageUris[] {
  if (card.image_uris) return [card.image_uris];
  return (card.card_faces ?? []).flatMap((f) => (f.image_uris ? [f.image_uris] : []));
}

export function isDoubleFaced(card: Card): boolean {
  return !card.image_uris && faceImages(card).length > 1;
}

export function imageUrl(card: Card, face: number, size: 'small' | 'normal' | 'large'): string | undefined {
  const imgs = faceImages(card);
  const img = imgs[face] ?? imgs[0];
  if (!img) return undefined;
  return img[size] ?? img.normal;
}

export function frontFace(card: Card): CardFace | undefined {
  return card.card_faces?.[0];
}

export function manaCost(card: Card): string {
  if (card.mana_cost) return card.mana_cost;
  return (card.card_faces ?? [])
    .map((f) => f.mana_cost ?? '')
    .filter(Boolean)
    .join(' // ');
}

/** Typzeile der Vorderseite (für Gruppierung). */
export function frontTypeLine(card: Card): string {
  const line = card.type_line ?? frontFace(card)?.type_line ?? '';
  return line.split('//')[0]?.trim() ?? '';
}

/** Vorderseitenname ("Fire // Ice" -> "Fire"). */
/** Anzeigename: gedruckter (z. B. deutscher) Name, falls vorhanden; die Identität bleibt `card.name`. */
export function displayName(card: Card): string {
  return card.lang && card.lang !== 'en' && card.printed_name ? card.printed_name : card.name;
}

export function frontName(name: string): string {
  return name.split('//')[0]?.trim() ?? name;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

/** Leitet Deckbau-Regeln aus Oracle-Text/Typzeile ab. */
export function deriveRules(text: string, typeLine: string): CardRules | undefined {
  const rules: CardRules = {};
  if (/A deck can have any number of cards named/i.test(text)) rules.anyNumber = true;
  const up = /A deck can have up to (\w+) cards named/i.exec(text);
  if (up) {
    const n = NUMBER_WORDS[(up[1] ?? '').toLowerCase()] ?? Number(up[1]);
    if (Number.isFinite(n) && n > 0) rules.maxCopies = n;
  }
  if (/can be your commander/i.test(text)) rules.canBeCommander = true;
  const pw = /Partner with ([^(\n]+)/i.exec(text);
  if (pw) rules.partnerWith = (pw[1] ?? '').trim();
  else {
    const pg = /^Partner(?:\s*[—-]\s*([^(\n]+))?\s*(?:\(|$)/im.exec(text);
    if (pg) rules.partnerGroup = (pg[1] ?? '').trim().toLowerCase();
  }
  if (/Choose a Background/i.test(text)) rules.chooseBackground = true;
  if (/Friends forever/i.test(text)) rules.friendsForever = true;
  void typeLine;
  return Object.keys(rules).length > 0 ? rules : undefined;
}

const KEPT_FORMATS = ['standard', 'pioneer', 'modern', 'legacy', 'vintage', 'pauper', 'commander'];

/** Entfernt nur die Felder, die die App nicht braucht (hält localStorage klein). */
export function slimCard(c: Card, opts: { text?: boolean } = {}): Card {
  const slimImages = (i?: ImageUris): ImageUris | undefined =>
    i ? { small: i.small, normal: i.normal, large: i.large } : undefined;
  const text = [c.oracle_text, ...(c.card_faces ?? []).map((f) => f.oracle_text)].filter(Boolean).join('\n');
  const legalities = c.legalities
    ? Object.fromEntries(KEPT_FORMATS.flatMap((f) => (c.legalities?.[f] ? [[f, c.legalities[f]]] : [])))
    : undefined;
  const out: Card = {
    id: c.id,
    oracle_id: c.oracle_id,
    lang: c.lang,
    printed_name: c.printed_name,
    released_at: c.released_at,
    name: c.name,
    set: c.set,
    set_name: c.set_name,
    collector_number: c.collector_number,
    rarity: c.rarity,
    layout: c.layout,
    mana_cost: c.mana_cost,
    cmc: c.cmc,
    type_line: c.type_line,
    colors: c.colors,
    color_identity: c.color_identity,
    produced_mana: c.produced_mana,
    legalities,
    finishes: c.finishes,
    rules: deriveRules(text, c.type_line ?? ''),
    image_uris: slimImages(c.image_uris),
    prices: { eur: c.prices?.eur ?? null, eur_foil: c.prices?.eur_foil ?? null },
    purchase_uris: c.purchase_uris?.cardmarket ? { cardmarket: c.purchase_uris.cardmarket } : undefined,
  };
  if (opts.text && c.oracle_text) out.oracle_text = c.oracle_text; // nur für Such-/Detailansicht, nie im Deck gespeichert
  if (c.card_faces) {
    out.card_faces = c.card_faces.map((f) => ({
      name: f.name,
      oracle_text: opts.text ? f.oracle_text : undefined,
      mana_cost: f.mana_cost,
      type_line: f.type_line,
      image_uris: slimImages(f.image_uris),
    }));
  }
  return out;
}

/** Verfügbare Finishes; für alte gespeicherte Karten ohne `finishes` Standardannahme. */
export function availableFinishes(card: Card): ('nonfoil' | 'foil' | 'etched')[] {
  return card.finishes && card.finishes.length > 0 ? card.finishes : ['nonfoil', 'foil'];
}
