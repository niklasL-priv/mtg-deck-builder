/** Nur die Felder, die die App tatsächlich benötigt. */

export type ColorSymbol = 'W' | 'U' | 'B' | 'R' | 'G';

export interface ImageUris {
  small?: string;
  normal: string;
  large?: string;
}

export interface CardFace {
  name: string;
  mana_cost?: string;
  type_line?: string;
  image_uris?: ImageUris;
}

export interface Prices {
  eur: string | null;
  eur_foil: string | null;
}

export interface Card {
  id: string;
  oracle_id?: string;
  name: string;
  set: string;
  set_name: string;
  collector_number: string;
  rarity: string;
  layout: string;
  mana_cost?: string;
  cmc: number;
  type_line?: string;
  colors?: ColorSymbol[];
  color_identity?: ColorSymbol[];
  image_uris?: ImageUris;
  card_faces?: CardFace[];
  prices: Prices;
  purchase_uris?: { cardmarket?: string };
}

export interface SetInfo {
  code: string;
  name: string;
  set_type: string;
  released_at?: string;
  digital: boolean;
}

export interface ScryfallList<T> {
  object: 'list';
  data: T[];
  has_more: boolean;
  next_page?: string;
  total_cards?: number;
  not_found?: CollectionIdentifier[];
  warnings?: string[];
}

export type CollectionIdentifier =
  | { name: string }
  | { id: string }
  | { set: string; collector_number: string };

export interface ScryfallErrorBody {
  object: 'error';
  status: number;
  code: string;
  details: string;
  warnings?: string[];
}

export type SortOrder = 'name' | 'cmc' | 'eur' | 'released';
