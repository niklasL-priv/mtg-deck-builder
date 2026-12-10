import { describe, expect, it } from 'vitest';
import { decodeShare, encodeShare, readShareHash, shareUrl, type SharePayload } from './share';
import { formatDeckList, parseDeckList } from './deckParser';

const payload = (t: string, extra: Partial<SharePayload> = {}): SharePayload => ({ v: 1, n: 'Mein Deck äöü €', f: 'modern', t, ...extra });

describe('Teilen per URL', () => {
  it('Roundtrip inkl. Umlauten und Sonderzeichen', async () => {
    const p = payload("4 Lightning Bolt (M10) 146\n1 Fire // Ice *F*\n\nSideboard\n2 Négate");
    expect(await decodeShare(await encodeShare(p))).toEqual(p);
  });
  it('Token ist URL-sicher und komprimiert', async () => {
    const text = Array.from({ length: 80 }, (_, i) => `${(i % 4) + 1} Beispielkarte Nummer ${i} (SET) ${i}`).join('\n');
    const token = await encodeShare(payload(text));
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeLessThan(text.length * 0.6);
  });
  it('Deckliste übersteht den Weg (Export -> Link -> Parser)', async () => {
    const card = { id: 'x', name: 'Sol Ring', set: 'c21', set_name: 'C21', collector_number: '263', rarity: 'uncommon', layout: 'normal', cmc: 1, prices: { eur: null, eur_foil: null } };
    const text = formatDeckList({ main: [{ card, qty: 1, finish: 'foil' }], side: [], commander: [], maybe: [{ card, qty: 2, finish: 'nonfoil' }] });
    const back = await decodeShare(await encodeShare(payload(text)));
    expect(parseDeckList(back?.t ?? '').lines.map((l) => [l.name, l.qty, l.finish, l.zone])).toEqual([['Sol Ring', 1, 'foil', 'main'], ['Sol Ring', 2, 'nonfoil', 'maybe']]);
  });
  it('lehnt Müll, falsche Version und unbekannte Formate ab bzw. korrigiert sie', async () => {
    expect(await decodeShare('%%%')).toBeNull();
    expect(await decodeShare('AAAA')).toBeNull();
    expect(await decodeShare(await encodeShare({ ...payload('x'), v: 2 } as unknown as SharePayload))).toBeNull();
    expect((await decodeShare(await encodeShare(payload('x', { f: 'bogus' as never }))))?.f).toBe('freeform');
  });
  it('begrenzt die entpackte Größe (Zip-Bomb)', async () => {
    const big = await encodeShare(payload('a'.repeat(900_000)));
    expect(await decodeShare(big)).toBeNull();
  });
  it('Hash-Parsing', () => {
    expect(readShareHash('#share=abc')).toBe('abc');
    expect(readShareHash('#share=')).toBeNull();
    expect(readShareHash('#other')).toBeNull();
    expect(shareUrl('https://x.test/app', 'abc')).toBe('https://x.test/app#share=abc');
  });
});
