import type { SessionTranslationEvent } from '../types/os';
import { countSubstantiveMeanings } from './semanticConsistency';

/**
 * Display instability: the labor of translation registering in the display itself.
 * Faint, brief, infrequent. Never while nothing is being translated.
 */
export const INSTABILITY_CONFIG = {
  /** At most one artifact in this period. */
  minGapMs: 2600,
  /** While a translation is in progress: chance per tick. */
  tickMs: 900,
  pendingChance: 0.14,
  /** After a completed translation that discarded meaning. */
  lossChance: 0.45,
  lossDelayMs: [160, 1400] as const,
  /** Below this capacity, chances rise gradually (up to double at zero). */
  lowCapacity: 50,
  durationMs: [60, 140] as const,
} as const;

export type ArtifactKind = 'line' | 'shift';

export interface DisplayArtifact {
  id: number;
  kind: ArtifactKind;
  /** Vertical position, as a fraction of the viewport height. */
  y: number;
  /** Band height in px (1–2 for a line, a few px for a shift). */
  height: number;
  /** Horizontal displacement in px (shift only). */
  dx: number;
  /** Light or dark line. */
  tone: 'light' | 'dark';
  durationMs: number;
}

/** Whether a completed operation lost substantive meaning on its way to the recipient. */
export function isLossyOperation(op: Pick<SessionTranslationEvent, 'unchanged' | 'semantics'>): boolean {
  if (op.unchanged || !op.semantics) return false;
  return countSubstantiveMeanings(op.semantics.discardedMeanings ?? []) > 0;
}

/** Multiplier from declining translation capacity: 1 at or above lowCapacity, 2 at zero. */
export function capacityFactor(capacity: number): number {
  const c = Math.max(0, Math.min(100, capacity));
  const low = INSTABILITY_CONFIG.lowCapacity;
  return c >= low ? 1 : 1 + (low - c) / low;
}

export function createArtifact(id: number, capacity: number, random: () => number = Math.random): DisplayArtifact {
  const strain = capacityFactor(capacity) - 1; // 0..1
  const kind: ArtifactKind = random() < 0.55 ? 'line' : 'shift';
  const [minD, maxD] = INSTABILITY_CONFIG.durationMs;
  return {
    id,
    kind,
    y: 0.06 + random() * 0.88,
    height: kind === 'line' ? (random() < 0.75 ? 1 : 2) : Math.round(3 + random() * (6 + 10 * strain)),
    dx: kind === 'shift' ? (random() < 0.5 ? -1 : 1) * Math.round(2 + random() * (2 + 3 * strain)) : 0,
    tone: random() < 0.6 ? 'light' : 'dark',
    durationMs: Math.round(minD + random() * (maxD - minD)),
  };
}
