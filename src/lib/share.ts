import type { FormatId } from '../types/deck';
import { FORMAT_RULES } from './formatRules';

export const SHARE_PREFIX = '#share=';
const MAX_TEXT = 100_000;
const MAX_INFLATED_BYTES = 400_000;

export interface SharePayload {
  v: 1;
  /** Deckname */
  n: string;
  /** Format */
  f: FormatId;
  /** Deckliste als Text (Abschnitte Commander, Deck, Sideboard, Maybeboard; Foil/Etched als Markierung) */
  t: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function pipe(data: Uint8Array, transform: CompressionStream | DecompressionStream, limit?: number): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(transform).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (limit !== undefined && total > limit) {
      await reader.cancel();
      throw new Error('Daten zu groß');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

/** JSON -> deflate-raw -> Base64url (nativ per CompressionStream, ohne Bibliothek). */
export async function encodeShare(payload: SharePayload): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  return toBase64Url(await pipe(raw, new CompressionStream('deflate-raw')));
}

/** Liefert null bei ungültigen, manipulierten oder zu großen Daten (Dekompressionslimit gegen Zip-Bomben). */
export async function decodeShare(token: string): Promise<SharePayload | null> {
  try {
    const inflated = await pipe(fromBase64Url(token), new DecompressionStream('deflate-raw'), MAX_INFLATED_BYTES);
    const p: unknown = JSON.parse(new TextDecoder().decode(inflated));
    if (typeof p !== 'object' || p === null) return null;
    const { v, n, f, t } = p as Record<string, unknown>;
    if (v !== 1 || typeof t !== 'string' || t.length > MAX_TEXT) return null;
    return {
      v: 1,
      n: (typeof n === 'string' ? n : 'Geteiltes Deck').slice(0, 100),
      f: typeof f === 'string' && f in FORMAT_RULES ? (f as FormatId) : 'freeform',
      t,
    };
  } catch {
    return null;
  }
}

export const shareUrl = (base: string, token: string) => `${base}${SHARE_PREFIX}${token}`;

/** Extrahiert das Token aus `location.hash` (oder null). */
export function readShareHash(hash: string): string | null {
  return hash.startsWith(SHARE_PREFIX) && hash.length > SHARE_PREFIX.length ? hash.slice(SHARE_PREFIX.length) : null;
}
