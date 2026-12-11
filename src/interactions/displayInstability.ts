import type { SessionTranslationEvent } from '../types/os';
import { countSubstantiveMeanings } from './semanticConsistency';

/**
 * Display instability: the labor of translation registering in the display itself,
 * as a malfunctioning screen would — horizontal bands of the image lose alignment
 * for a moment and then resettle. Driven only by translation; never at rest.
 */
export const INSTABILITY_CONFIG = {
  /** While a translation is in progress: chance per tick (before capacity strain). */
  tickMs: 900,
  pendingChance: 0.2,
  /** After a completed translation that discarded meaning. */
  lossChance: 0.6,
  lossDelayMs: [120, 900] as const,
  /** Ceiling on any single chance. */
  maxChance: 0.95,
  /** Minimum interval between disturbances: at full capacity, and when depleted. */
  minGapMs: { full: 6000, depleted: 2500 } as const,
  /** Minimum interval when an operation requiring unavailable translation is attempted. */
  refusalGapMs: 1000,
  /** Total duration of one disturbance. */
  durationMs: [300, 500] as const,
} as const;

export interface DisplacedBand {
  /** Top edge in px from the top of the viewport. */
  y: number;
  height: number;
  /** Horizontal displacement in px. */
  dx: number;
  /** Vertical displacement in px; positive repeats the content just above the band. Usually 0. */
  dy: number;
}

export interface DisplayFault {
  id: number;
  bands: DisplacedBand[];
  durationMs: number;
  /** Fraction of the duration after which the bands partly resettle (one step, no animation). */
  settleAt: number;
}

/** Whether a completed operation lost substantive meaning on its way to the recipient. */
export function isLossyOperation(op: Pick<SessionTranslationEvent, 'unchanged' | 'semantics'>): boolean {
  if (op.unchanged || !op.semantics) return false;
  return countSubstantiveMeanings(op.semantics.discardedMeanings ?? []) > 0;
}

/** 0 at full capacity, 1 when capacity is spent. */
export function capacityStrain(capacity: number): number {
  return (100 - Math.max(0, Math.min(100, capacity))) / 100;
}

/** Frequency multiplier: 1 at full capacity, 2.5 when depleted. */
export function capacityFactor(capacity: number): number {
  return 1 + 1.5 * capacityStrain(capacity);
}

export function minGapMs(capacity: number): number {
  const { full, depleted } = INSTABILITY_CONFIG.minGapMs;
  return Math.round(full - (full - depleted) * capacityStrain(capacity));
}

export function chanceFor(base: number, capacity: number): number {
  return Math.min(INSTABILITY_CONFIG.maxChance, base * capacityFactor(capacity));
}

/**
 * One disturbance: one to three horizontal bands displaced sideways. Lower capacity
 * produces more, taller and further-displaced bands, and occasionally a band that
 * repeats the content above it.
 */
export function createFault(
  id: number,
  capacity: number,
  viewportHeight: number,
  random: () => number = Math.random,
): DisplayFault {
  const s = capacityStrain(capacity);
  const count = 1 + (random() < 0.25 + 0.5 * s ? 1 : 0) + (random() < 0.6 * s ? 1 : 0);
  const bands: DisplacedBand[] = [];
  for (let i = 0; i < count; i += 1) {
    const height = Math.round(14 + random() * 36 + s * random() * 90);
    const y = Math.round(random() * Math.max(0, viewportHeight - height));
    const magnitude = Math.round(10 + random() * 14 + s * random() * 46);
    const repeat = s > 0.4 && random() < 0.25;
    bands.push({
      y,
      height,
      dx: (random() < 0.5 ? -1 : 1) * (repeat ? Math.round(magnitude / 3) : magnitude),
      dy: repeat ? Math.round(height * (0.4 + random() * 0.4)) : 0,
    });
  }
  const [minD, maxD] = INSTABILITY_CONFIG.durationMs;
  return {
    id,
    bands,
    durationMs: Math.round(minD + random() * (maxD - minD)),
    settleAt: 0.5 + random() * 0.2,
  };
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The parts of `target` not covered by any of `occluders` (axis-aligned rectangle subtraction). */
export function visibleRegions(target: Rect, occluders: Rect[]): Rect[] {
  let pieces: Rect[] = [target];
  for (const o of occluders) {
    const next: Rect[] = [];
    for (const p of pieces) {
      const left = Math.max(p.x, o.x);
      const right = Math.min(p.x + p.width, o.x + o.width);
      const top = Math.max(p.y, o.y);
      const bottom = Math.min(p.y + p.height, o.y + o.height);
      if (left >= right || top >= bottom) {
        next.push(p);
        continue;
      }
      if (p.y < top) next.push({ x: p.x, y: p.y, width: p.width, height: top - p.y });
      if (bottom < p.y + p.height) next.push({ x: p.x, y: bottom, width: p.width, height: p.y + p.height - bottom });
      if (p.x < left) next.push({ x: p.x, y: top, width: left - p.x, height: bottom - top });
      if (right < p.x + p.width) next.push({ x: right, y: top, width: p.x + p.width - right, height: bottom - top });
    }
    pieces = next;
  }
  return pieces.filter((r) => r.width > 0 && r.height > 0);
}
