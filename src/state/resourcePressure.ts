import type { SessionTranslationEvent } from '../types/os';

/**
 * Speculative resource model. Emotional capacity (the battery) is nonrenewable within a
 * guest session. Memory (contexts held open) and storage (discarded meaning still in
 * Trash) raise the cost of subsequent translations; Low Power Mode lowers it. Every
 * multiplier is fixed at the moment a translation is recorded, so relieving pressure
 * later changes only the cost of future translations and never restores capacity.
 */
export const RESOURCE_PRESSURE_CONFIG = {
  memory: { perAdditionalContext: 0.1, max: 1.4, high: 1.3 },
  storage: { freeItems: 2, perItem: 0.05, max: 1.3, high: 1.15 },
  combinedMax: 1.6,
  lowPower: { threshold: 20, critical: 10, costFactor: 0.7 },
  cpu: { windowMs: 30_000, idle: 3, perPending: 45, perUnit: 2 },
  /** Share of display strain from spent capacity and from current pressure. */
  strain: { spent: 0.6, pressure: 0.4 },
} as const;

export interface ResourceConditions {
  memory: number;
  storage: number;
  lowPower: boolean;
  /** Combined multiplier applied to the operation's cost. */
  multiplier: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function contextKey(app: string, recipientId: string): string {
  return `${app}:${recipientId}`;
}

/** ×1.0 for a single context, rising with each additional context held open. */
export function memoryPressure(residentContextCount: number): number {
  const { perAdditionalContext, max } = RESOURCE_PRESSURE_CONFIG.memory;
  return round2(Math.min(max, 1 + perAdditionalContext * Math.max(0, residentContextCount - 1)));
}

/** ×1.0 while little discarded meaning remains in Trash, rising as it accumulates. */
export function storagePressure(activeDiscardedCount: number): number {
  const { freeItems, perItem, max } = RESOURCE_PRESSURE_CONFIG.storage;
  return round2(Math.min(max, 1 + perItem * Math.max(0, activeDiscardedCount - freeItems)));
}

export function combinedPressure(memory: number, storage: number): number {
  return round2(Math.min(RESOURCE_PRESSURE_CONFIG.combinedMax, memory * storage));
}

/**
 * Conditions under which a translation into `destinationKey` is performed now. The
 * destination is held in memory by the act of translating into it.
 */
export function conditionsFor(params: {
  residentContexts: readonly string[];
  destinationKey: string;
  activeDiscardedCount: number;
  lowPower: boolean;
}): ResourceConditions {
  const resident = new Set(params.residentContexts);
  resident.add(params.destinationKey);
  const memory = memoryPressure(resident.size);
  const storage = storagePressure(params.activeDiscardedCount);
  const pressure = combinedPressure(memory, storage);
  const multiplier = round2(
    pressure * (params.lowPower ? RESOURCE_PRESSURE_CONFIG.lowPower.costFactor : 1),
  );
  return { memory, storage, lowPower: params.lowPower, multiplier };
}

/** Contexts remain resident until their application is closed. */
export function releaseApplicationContexts(residentContexts: readonly string[], appId: string): string[] {
  return residentContexts.filter((key) => !key.startsWith(`${appId}:`));
}

/** Simulated CPU load: translations in progress plus recently expended labor. */
export function cpuLoad(
  pendingCount: number,
  operations: readonly Pick<SessionTranslationEvent, 'timestamp' | 'emotionalLaborCost'>[],
  now: number,
): number {
  const { windowMs, idle, perPending, perUnit } = RESOURCE_PRESSURE_CONFIG.cpu;
  const recent = operations
    .filter((op) => now - op.timestamp < windowMs)
    .reduce((sum, op) => sum + op.emotionalLaborCost, 0);
  return Math.min(100, Math.round(idle + pendingCount * perPending + recent * perUnit));
}

/** 0–1: how unsettled the display is, from spent capacity and current pressure. */
export function resourceStrain(capacity: number, pressure: number): number {
  const spent = (100 - Math.max(0, Math.min(100, capacity))) / 100;
  const { combinedMax } = RESOURCE_PRESSURE_CONFIG;
  const pressureShare = Math.max(0, Math.min(1, (pressure - 1) / (combinedMax - 1)));
  return RESOURCE_PRESSURE_CONFIG.strain.spent * spent + RESOURCE_PRESSURE_CONFIG.strain.pressure * pressureShare;
}
