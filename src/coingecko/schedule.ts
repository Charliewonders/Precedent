/** Ages (hours) at which the collector re-checks every pool. 168 h (7 days) is for outcomes only. */
export const SNAPSHOT_AT_H = [1, 6, 24, 72, 168] as const;

export interface Tracked {
  pool: string;
  createdAt: number;
  done: number[]; // checkpoint hours already captured
}

/**
 * Checkpoints a pool is due for now: old enough, not yet captured, and not missed by too much
 * (within a factor of 1.5, so a 6 h snapshot is never taken at 20 h).
 */
export function dueCheckpoints(t: Tracked, now: number): number[] {
  const age = (now - t.createdAt) / 3_600_000;
  return SNAPSHOT_AT_H.filter((c) => age >= c && age <= c * 1.5 && !t.done.includes(c));
}

/** A pool needs no more work once every checkpoint is captured or out of reach. */
export function finished(t: Tracked, now: number): boolean {
  const age = (now - t.createdAt) / 3_600_000;
  return SNAPSHOT_AT_H.every((c) => t.done.includes(c) || age > c * 1.5);
}

export function chunk<T>(xs: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += size) out.push(xs.slice(i, i + size));
  return out;
}
