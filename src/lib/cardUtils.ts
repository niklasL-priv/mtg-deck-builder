import type { Card, CardFace, ImageUris } from '../types/scryfall';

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
export function frontName(name: string): string {
  return name.split('//')[0]?.trim() ?? name;
}

/** Entfernt nur die Felder, die die App nicht braucht (hält localStorage klein). */
export function slimCard(c: Card): Card {
  const slimImages = (i?: ImageUris): ImageUris | undefined =>
    i ? { small: i.small, normal: i.normal, large: i.large } : undefined;
  const out: Card = {
    id: c.id,
    oracle_id: c.oracle_id,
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
    image_uris: slimImages(c.image_uris),
    prices: { eur: c.prices?.eur ?? null, eur_foil: c.prices?.eur_foil ?? null },
    purchase_uris: c.purchase_uris?.cardmarket ? { cardmarket: c.purchase_uris.cardmarket } : undefined,
  };
  if (c.card_faces) {
    out.card_faces = c.card_faces.map((f) => ({
      name: f.name,
      mana_cost: f.mana_cost,
      type_line: f.type_line,
      image_uris: slimImages(f.image_uris),
    }));
  }
  return out;
}
