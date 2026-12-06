import { ageHours } from "./parse.ts";
import { features, fitsCheckpoint } from "./features.ts";
import type { Band, PoolSnapshot, Precedent } from "./types.ts";

/** Below this much liquidity a pool is effectively drained: you could not sell into it. */
export const DRAINED_USD = 500;

/** Shortest wait between the checkpoint and the outcome we accept. */
export const MIN_HORIZON_H = 24;

export function band(change: number, liquidityAfterUsd: number): Band {
  if (liquidityAfterUsd < DRAINED_USD || change <= -0.9) return "wiped";
  if (change <= -0.5) return "lost";
  if (change < 1) return "held";
  if (change < 4) return "doubled";
  return "moon";
}

/** Plain words for each band, used in the app and the summary sentence. */
export const BAND_WORDS: Record<Band, string> = {
  wiped: "wiped out (lost 90% or more, or the pool was drained)",
  lost: "lost most of their value (down 50 to 90%)",
  held: "roughly held (between down 50% and up 100%)",
  doubled: "doubled or better (up 2 to 5 times)",
  moon: "went up 5 times or more",
};

/**
 * Build precedents for one pool from its snapshots over time.
 * For each checkpoint we take the snapshot nearest that age, and the latest snapshot
 * at least MIN_HORIZON_H later as the outcome.
 */
export function precedentsFor(
  snapshots: PoolSnapshot[],
  checkpoints: readonly number[],
): Precedent[] {
  if (snapshots.length < 2) return [];
  const sorted = [...snapshots].sort((x, y) => x.observedAt - y.observedAt);
  const last = sorted[sorted.length - 1]!;
  const out: Precedent[] = [];

  for (const c of checkpoints) {
    let at: PoolSnapshot | undefined;
    let bestGap = Infinity;
    for (const s of sorted) {
      const age = ageHours(s);
      if (!fitsCheckpoint(age, c)) continue;
      const gap = Math.abs(Math.log(age / c));
      if (gap < bestGap) {
        bestGap = gap;
        at = s;
      }
    }
    if (!at) continue;
    const horizonH = (last.observedAt - at.observedAt) / 3_600_000;
    if (horizonH < MIN_HORIZON_H) continue;
    const change = last.priceUsd / at.priceUsd - 1;
    out.push({
      pool: at.pool,
      name: at.name,
      checkpointH: c,
      features: features(at),
      change,
      band: band(change, last.liquidityUsd),
      horizonH,
    });
  }
  return out;
}
