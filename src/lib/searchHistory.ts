import type { Filters } from './queryBuilder';
import { buildQuery } from './queryBuilder';

export const HISTORY_LIMIT = 15;

export interface SavedSearch {
  id: string;
  name: string;
  filters: Filters;
}

/** Kurzbeschreibung einer Suche für Listen. */
export function searchLabel(f: Filters): string {
  const q = buildQuery(f);
  return q ? `${q} · ${f.order}` : `(leer) · ${f.order}`;
}

const key = (f: Filters) => JSON.stringify(f);

/** Neueste zuerst, ohne Duplikate, begrenzt. */
export function pushHistory(list: Filters[], f: Filters, limit = HISTORY_LIMIT): Filters[] {
  return [f, ...list.filter((x) => key(x) !== key(f))].slice(0, limit);
}
