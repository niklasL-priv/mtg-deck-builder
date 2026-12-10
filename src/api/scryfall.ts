/**
 * Zentraler Scryfall-Client.
 *  - Queue mit >= 100 ms Abstand zwischen Request-Starts (max. ~10 req/s)
 *  - `Accept: application/json` bei jedem Request
 *  - Retry mit Backoff bei 429 (und kurzzeitigen 5xx), respektiert `Retry-After`
 *  - Cache: Map im Speicher + localStorage mit Zeitstempel (TTL 24 h)
 *  - Abbruch per AbortSignal (auch für wartende Requests in der Queue)
 */
import type {
  Card,
  CollectionIdentifier,
  ScryfallErrorBody,
  ScryfallList,
  SetInfo,
  SortOrder,
} from '../types/scryfall';
import { slimCard } from '../lib/cardUtils';
import { storageGet, storageKeys, storageRemove, storageSet } from '../lib/storage';

const BASE_URL = 'https://api.scryfall.com';
export const MIN_INTERVAL_MS = 100;
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** Einträge bleiben so lange als Offline-Fallback erhalten (stale-if-error). */
export const STALE_MAX_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_RETRIES = 4;
const LS_PREFIX = 'mtg:api:v3:';
const LEGACY_LS_PREFIX = 'mtg:api:'; // Cache-Format v1 (ohne Legalitäten/Finishes) wird verworfen
/** Größere Antworten bleiben nur im Speicher, um localStorage (~5 MB) nicht zu sprengen. */
const MAX_PERSIST_BYTES = 400_000;
export const COLLECTION_BATCH = 75;

export class ScryfallError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ScryfallError';
    this.status = status;
    this.code = code;
  }
}

export function isAbortError(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError';
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/* ------------------------------------------------------------------ Queue */

interface Job {
  task: () => Promise<unknown>;
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
}

export class RequestQueue {
  private queue: Job[] = [];
  private pumping = false;
  private nextAllowed = 0;

  constructor(private readonly interval = MIN_INTERVAL_MS) {}

  enqueue<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) return reject(abortError());
      const job: Job = { task, resolve: resolve as (v: unknown) => void, reject, signal };
      if (signal) {
        job.onAbort = () => {
          const i = this.queue.indexOf(job);
          if (i >= 0) {
            this.queue.splice(i, 1);
            reject(abortError());
          }
        };
        signal.addEventListener('abort', job.onAbort, { once: true });
      }
      this.queue.push(job);
      void this.pump();
    });
  }

  /** Sperrt die Queue für `ms` (z. B. nach HTTP 429). */
  pause(ms: number): void {
    this.nextAllowed = Math.max(this.nextAllowed, Date.now() + ms);
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (this.queue.length > 0) {
        const wait = this.nextAllowed - Date.now();
        if (wait > 0) await sleep(wait);
        const job = this.queue.shift();
        if (!job) break;
        if (job.onAbort) job.signal?.removeEventListener('abort', job.onAbort);
        if (job.signal?.aborted) {
          job.reject(abortError());
          continue;
        }
        this.nextAllowed = Date.now() + this.interval;
        job.task().then(job.resolve, job.reject);
      }
    } finally {
      this.pumping = false;
    }
  }
}

const queue = new RequestQueue();

/* ------------------------------------------------------------------ Cache */

interface CacheEntry {
  t: number;
  v: unknown;
}

const memory = new Map<string, CacheEntry>();

function cacheGet(key: string, ttl: number): unknown | undefined {
  const now = Date.now();
  const mem = memory.get(key);
  if (mem) {
    if (now - mem.t < ttl) return mem.v;
    if (now - mem.t >= STALE_MAX_MS) memory.delete(key);
  }
  const raw = storageGet(LS_PREFIX + key);
  if (raw) {
    try {
      const entry = JSON.parse(raw) as CacheEntry;
      if (typeof entry.t === 'number' && now - entry.t < ttl) {
        memory.set(key, entry);
        return entry.v;
      }
      if (typeof entry.t === 'number' && now - entry.t < STALE_MAX_MS) return undefined;
    } catch {
      /* defekter Eintrag */
    }
    storageRemove(LS_PREFIX + key);
  }
  return undefined;
}

function cacheSet(key: string, value: unknown): void {
  const entry: CacheEntry = { t: Date.now(), v: value };
  memory.set(key, entry);
  const json = JSON.stringify(entry);
  if (json.length > MAX_PERSIST_BYTES) return;
  if (!storageSet(LS_PREFIX + key, json)) {
    pruneCache(true);
    storageSet(LS_PREFIX + key, json);
  }
}

/** Entfernt abgelaufene Einträge; mit `all` den kompletten API-Cache. */
export function pruneCache(all = false): void {
  const now = Date.now();
  for (const k of storageKeys(LEGACY_LS_PREFIX)) if (!k.startsWith(LS_PREFIX)) storageRemove(k);
  for (const k of storageKeys(LS_PREFIX)) {
    if (all) {
      storageRemove(k);
      continue;
    }
    try {
      const entry = JSON.parse(storageGet(k) ?? '') as CacheEntry;
      if (now - entry.t >= STALE_MAX_MS) storageRemove(k);
    } catch {
      storageRemove(k);
    }
  }
}

if (typeof window !== 'undefined') setTimeout(() => pruneCache(false), 3000);

export function clearMemoryCache(): void {
  memory.clear();
}

/* ---------------------------------------------------------------- Request */

interface RequestOptions<T> {
  method?: 'GET' | 'POST';
  body?: unknown;
  signal?: AbortSignal;
  /** `bypass`: Cache nicht lesen, Ergebnis aber speichern (z. B. Preis-Refresh). */
  cache?: 'default' | 'bypass';
  transform?: (raw: unknown) => T;
}

function retryDelay(res: Response, attempt: number): number {
  const header = Number(res.headers.get('Retry-After'));
  const backoff = 2000 * 2 ** attempt;
  return Number.isFinite(header) && header > 0 ? Math.max(header * 1000, backoff) : backoff;
}

async function parseError(res: Response): Promise<ScryfallError> {
  try {
    const body = (await res.json()) as Partial<ScryfallErrorBody>;
    return new ScryfallError(res.status, body.code ?? 'error', body.details ?? `HTTP ${res.status}`);
  } catch {
    return new ScryfallError(res.status, 'error', `HTTP ${res.status}`);
  }
}

export async function request<T>(path: string, opts: RequestOptions<T> = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const key = `${method} ${path} ${opts.body ? JSON.stringify(opts.body) : ''}`;
  if (opts.cache !== 'bypass') {
    const hit = cacheGet(key, CACHE_TTL_MS);
    if (hit !== undefined) return hit as T;
  }

  const init: RequestInit = {
    method,
    headers: {
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  };

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await queue.enqueue(() => fetch(BASE_URL + path, init), opts.signal);
    } catch (e) {
      if (isAbortError(e)) throw e;
      // Preis-Refresh (bypass) darf nie stillschweigend alte Daten als frisch liefern.
      const stale = opts.cache === 'bypass' ? undefined : cacheGet(key, STALE_MAX_MS);
      if (stale !== undefined) return stale as T;
      throw new ScryfallError(0, 'network', 'Netzwerkfehler: Scryfall ist nicht erreichbar.');
    }

    if (res.ok) {
      const raw: unknown = await res.json();
      const value = opts.transform ? opts.transform(raw) : (raw as T);
      cacheSet(key, value);
      return value;
    }

    const retryable = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
    if (retryable && attempt < MAX_RETRIES) {
      const delay = retryDelay(res, attempt);
      queue.pause(delay);
      await sleep(delay, opts.signal);
      continue;
    }
    if (res.status === 429) {
      throw new ScryfallError(429, 'rate_limited', 'Zu viele Anfragen an Scryfall. Bitte später erneut versuchen.');
    }
    throw await parseError(res);
  }
}

/* -------------------------------------------------------------- Endpunkte */

export async function autocomplete(q: string, signal?: AbortSignal): Promise<string[]> {
  const res = await request<{ data: string[] }>(`/cards/autocomplete?q=${encodeURIComponent(q)}`, { signal });
  return res.data;
}

export interface SearchParams {
  q: string;
  order?: SortOrder;
  dir?: 'asc' | 'desc' | 'auto';
  unique?: 'cards' | 'prints' | 'art';
  page?: number;
}

export interface CardPage {
  cards: Card[];
  hasMore: boolean;
  total: number;
}

const slimListText = (raw: unknown): ScryfallList<Card> => {
  const list = raw as ScryfallList<Card>;
  return { ...list, data: list.data.map((c) => slimCard(c, { text: true })) };
};

const slimList = (raw: unknown): ScryfallList<Card> => {
  const list = raw as ScryfallList<Card>;
  return { ...list, data: list.data.map((c) => slimCard(c)) };
};

/** Suche mit Scryfall-Syntax. "Keine Treffer" (404) wird zu einer leeren Seite. */
export async function searchCards(p: SearchParams, signal?: AbortSignal): Promise<CardPage> {
  const qs = new URLSearchParams({ q: p.q, unique: p.unique ?? 'cards', page: String(p.page ?? 1) });
  if (p.order) qs.set('order', p.order);
  if (p.dir && p.dir !== 'auto') qs.set('dir', p.dir);
  try {
    const res = await request<ScryfallList<Card>>(`/cards/search?${qs}`, { signal, transform: slimListText });
    return { cards: res.data, hasMore: res.has_more, total: res.total_cards ?? res.data.length };
  } catch (e) {
    if (e instanceof ScryfallError && e.status === 404) return { cards: [], hasMore: false, total: 0 };
    throw e;
  }
}

export async function getNamedCard(
  by: { exact: string } | { fuzzy: string },
  signal?: AbortSignal,
): Promise<Card | null> {
  const qs = new URLSearchParams('exact' in by ? { exact: by.exact } : { fuzzy: by.fuzzy });
  try {
    return await request<Card>(`/cards/named?${qs}`, {
      signal,
      transform: (raw) => slimCard(raw as Card),
    });
  } catch (e) {
    if (e instanceof ScryfallError && e.status === 404) return null;
    throw e;
  }
}

export interface CollectionResult {
  cards: Card[];
  notFound: CollectionIdentifier[];
}

/** Sammelabruf in Blöcken à 75 Identifiern. */
export async function getCollection(
  identifiers: CollectionIdentifier[],
  opts: { signal?: AbortSignal; fresh?: boolean; onProgress?: (done: number, total: number) => void } = {},
): Promise<CollectionResult> {
  const cards: Card[] = [];
  const notFound: CollectionIdentifier[] = [];
  for (let i = 0; i < identifiers.length; i += COLLECTION_BATCH) {
    const batch = identifiers.slice(i, i + COLLECTION_BATCH);
    const res = await request<ScryfallList<Card>>('/cards/collection', {
      method: 'POST',
      body: { identifiers: batch },
      signal: opts.signal,
      cache: opts.fresh ? 'bypass' : 'default',
      transform: slimList,
    });
    cards.push(...res.data);
    notFound.push(...(res.not_found ?? []));
    opts.onProgress?.(Math.min(i + COLLECTION_BATCH, identifiers.length), identifiers.length);
  }
  return { cards, notFound };
}

export async function listSets(signal?: AbortSignal): Promise<SetInfo[]> {
  return request<SetInfo[]>('/sets', {
    signal,
    transform: (raw) =>
      (raw as { data: SetInfo[] }).data.map((s) => ({
        code: s.code,
        name: s.name,
        set_type: s.set_type,
        released_at: s.released_at,
        digital: s.digital,
      })),
  });
}

/** Alle Drucke einer Karte, aufsteigend nach Euro-Preis (max. `maxPages` Seiten). */
export async function getPrints(name: string, signal?: AbortSignal, maxPages = 3): Promise<Card[]> {
  const q = `!"${name.replace(/"/g, '')}" unique:prints order:eur`;
  const all: Card[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await searchCards({ q, dir: 'asc', page }, signal);
    all.push(...res.cards);
    if (!res.hasMore) break;
  }
  return all;
}

/** Benutzerfreundliche Fehlermeldung (Deutsch). */
export function describeError(e: unknown): string {
  if (e instanceof ScryfallError) {
    if (e.status === 0) return e.message;
    if (e.status === 429) return e.message;
    return `Scryfall-Fehler (${e.status}): ${e.message}`;
  }
  return e instanceof Error ? e.message : 'Unbekannter Fehler';
}
