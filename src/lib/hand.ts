export type Rng = () => number;

/** Deterministischer Zufall für Tests (mulberry32). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates, liefert eine neue Liste. */
export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

export const HAND_SIZE = 7;
export const MAX_MULLIGANS = 6;

export type Phase = 'choose' | 'bottom' | 'playing';

export interface HandState<T> {
  /** Oberste Karte zuerst */
  library: T[];
  hand: T[];
  mulligans: number;
  phase: Phase;
}

export function newGame<T>(cards: readonly T[], rng: Rng = Math.random): HandState<T> {
  const lib = shuffle(cards, rng);
  return { library: lib.slice(HAND_SIZE), hand: lib.slice(0, HAND_SIZE), mulligans: 0, phase: 'choose' };
}

/** London-Mulligan: alles neu mischen, 7 neue Karten ziehen (die Karten für unten werden erst beim Behalten gewählt). */
export function mulligan<T>(s: HandState<T>, rng: Rng = Math.random): HandState<T> {
  if (s.phase !== 'choose' || s.mulligans >= MAX_MULLIGANS) return s;
  const lib = shuffle([...s.hand, ...s.library], rng);
  return { library: lib.slice(HAND_SIZE), hand: lib.slice(0, HAND_SIZE), mulligans: s.mulligans + 1, phase: 'choose' };
}

/** Hand behalten: ohne Mulligan sofort spielbereit, sonst müssen `mulligans` Karten nach unten gelegt werden. */
export function keep<T>(s: HandState<T>): HandState<T> {
  if (s.phase !== 'choose') return s;
  return { ...s, phase: s.mulligans > 0 ? 'bottom' : 'playing' };
}

/** Legt die Karten an den angegebenen Handpositionen unter die Bibliothek (genau `mulligans` Stück). */
export function putOnBottom<T>(s: HandState<T>, indices: readonly number[]): HandState<T> {
  const unique = [...new Set(indices)].filter((i) => i >= 0 && i < s.hand.length);
  if (s.phase !== 'bottom' || unique.length !== s.mulligans) return s;
  const chosen = new Set(unique);
  return {
    ...s,
    hand: s.hand.filter((_, i) => !chosen.has(i)),
    library: [...s.library, ...unique.sort((a, b) => a - b).map((i) => s.hand[i] as T)],
    phase: 'playing',
  };
}

export function draw<T>(s: HandState<T>): HandState<T> {
  const top = s.library[0];
  if (s.phase !== 'playing' || top === undefined) return s;
  return { ...s, hand: [...s.hand, top], library: s.library.slice(1) };
}
