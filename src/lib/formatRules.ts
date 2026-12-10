import type { FormatId } from '../types/deck';

export interface FormatRule {
  id: FormatId;
  label: string;
  /** Schlüssel in `card.legalities`; undefined = keine Legalitätsprüfung */
  legalityKey?: string;
  minMain: number;
  /** Commander: Main + Commander exakt so viele Karten */
  exactTotal?: number;
  /** undefined = unbegrenzt, 0 = kein Sideboard */
  maxSide?: number;
  /** undefined = unbegrenzt */
  maxCopies?: number;
  commander: boolean;
}

export const FORMAT_RULES: Record<FormatId, FormatRule> = {
  standard: { id: 'standard', label: 'Standard', legalityKey: 'standard', minMain: 60, maxSide: 15, maxCopies: 4, commander: false },
  pioneer: { id: 'pioneer', label: 'Pioneer', legalityKey: 'pioneer', minMain: 60, maxSide: 15, maxCopies: 4, commander: false },
  modern: { id: 'modern', label: 'Modern', legalityKey: 'modern', minMain: 60, maxSide: 15, maxCopies: 4, commander: false },
  legacy: { id: 'legacy', label: 'Legacy', legalityKey: 'legacy', minMain: 60, maxSide: 15, maxCopies: 4, commander: false },
  vintage: { id: 'vintage', label: 'Vintage', legalityKey: 'vintage', minMain: 60, maxSide: 15, maxCopies: 4, commander: false },
  pauper: { id: 'pauper', label: 'Pauper', legalityKey: 'pauper', minMain: 60, maxSide: 15, maxCopies: 4, commander: false },
  commander: { id: 'commander', label: 'Commander', legalityKey: 'commander', minMain: 99, exactTotal: 100, maxSide: 0, maxCopies: 1, commander: true },
  freeform: { id: 'freeform', label: 'Limited / Freiform', minMain: 40, commander: false },
};

export const FORMAT_ORDER: FormatId[] = ['standard', 'pioneer', 'modern', 'legacy', 'vintage', 'pauper', 'commander', 'freeform'];

/** Empfohlene Länderanzahl (Faustregel) je Format. */
export function landRecommendation(format: FormatId): { min: number; max: number } {
  switch (format) {
    case 'commander': return { min: 36, max: 38 };
    case 'freeform': return { min: 16, max: 17 };
    default: return { min: 22, max: 26 };
  }
}
