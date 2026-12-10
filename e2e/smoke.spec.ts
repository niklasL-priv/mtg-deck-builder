import { expect, test, type Route } from '@playwright/test';

/**
 * Smoke-Test „Karte suchen → hinzufügen → Preis sichtbar“.
 * Die Scryfall-API wird gemockt (deterministisch, kein Netzwerk nötig);
 * die Mock-Antworten enthalten die CORS-Header, die Scryfall selbst sendet.
 */
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };

const bolt = {
  object: 'card', id: '11111111-1111-4111-8111-111111111111', oracle_id: 'o-bolt', name: 'Lightning Bolt',
  set: 'lea', set_name: 'Limited Edition Alpha', collector_number: '161', rarity: 'common', layout: 'normal',
  mana_cost: '{R}', cmc: 1, type_line: 'Instant', oracle_text: 'Lightning Bolt deals 3 damage to any target.',
  colors: ['R'], color_identity: ['R'], keywords: [], released_at: '1993-08-05',
  legalities: { modern: 'legal', commander: 'legal' }, finishes: ['nonfoil'],
  prices: { eur: '1.50', eur_foil: null, usd: null },
  image_uris: { small: 'https://cards.scryfall.io/small/bolt.jpg', normal: 'https://cards.scryfall.io/normal/bolt.jpg', large: 'https://cards.scryfall.io/large/bolt.jpg' },
};

const json = (route: Route, body: unknown) => route.fulfill({ status: 200, headers: CORS, body: JSON.stringify(body) });

test('Karte suchen → hinzufügen → Preis sichtbar', async ({ page }) => {
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = route.request().url();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (url.includes('/cards/autocomplete')) return json(route, { object: 'catalog', data: ['Lightning Bolt'] });
    if (url.includes('/cards/search')) return json(route, { object: 'list', total_cards: 1, has_more: false, data: [bolt] });
    return json(route, { object: 'list', data: [] });
  });
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }));

  await page.goto('/');
  const input = page.getByLabel('Kartenname oder Scryfall-Suche');
  await input.fill('lightning bolt');
  await page.keyboard.press('Enter');

  const tile = page.locator('.tile', { hasText: 'Lightning Bolt' });
  await expect(tile).toBeVisible();
  await expect(tile.locator('.tile__price')).toContainText('1,50 €'); // Preis schon in der Trefferliste (Hover-Leiste)

  await tile.locator('.tile__image').press('Enter'); // Enter = zum Main hinzufügen

  const row = page.locator('.row', { hasText: 'Lightning Bolt' });
  await expect(row).toBeVisible();
  await expect(row.locator('.row__price')).toContainText('1,50 €');
  await expect(page.locator('.deckhead__price')).toContainText('1,50 €');
});
