/** Hypergeometrische Verteilung (Ziehen ohne Zurücklegen), numerisch stabil über Log-Gamma-freie Produkte. */

/** ln(n!) per Summe (n <= ~400 genügt für Decks). */
const lnFactCache: number[] = [0, 0];
function lnFact(n: number): number {
  for (let i = lnFactCache.length; i <= n; i++) lnFactCache[i] = (lnFactCache[i - 1] as number) + Math.log(i);
  return lnFactCache[n] as number;
}
const lnChoose = (n: number, k: number): number => (k < 0 || k > n ? -Infinity : lnFact(n) - lnFact(k) - lnFact(n - k));

/** P(X = k): Population `N`, davon `K` Treffer, `n` gezogene Karten. */
export function hypergeoPmf(N: number, K: number, n: number, k: number): number {
  if (N < 0 || K < 0 || K > N || n < 0 || n > N) return 0;
  const lp = lnChoose(K, k) + lnChoose(N - K, n - k) - lnChoose(N, n);
  return Number.isFinite(lp) ? Math.exp(lp) : 0;
}

/** P(X >= k): mindestens `k` Treffer. */
export function hypergeoAtLeast(N: number, K: number, n: number, k: number): number {
  if (k <= 0) return 1;
  let sum = 0;
  for (let i = k; i <= Math.min(K, n); i++) sum += hypergeoPmf(N, K, n, i);
  return Math.min(1, sum);
}

/** Anzahl gesehener Karten bis Zug `turn` (Starthand 7; auf dem Spiel zieht man im 1. Zug nicht). */
export function cardsSeen(turn: number, onThePlay: boolean, handSize = 7): number {
  return handSize + Math.max(0, onThePlay ? turn - 1 : turn);
}
