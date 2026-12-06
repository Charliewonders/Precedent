import { ageHours } from "./parse.ts";
import type { Features, PoolSnapshot } from "./types.ts";

/** Ages (hours since the pool opened) at which we compare tokens. */
export const CHECKPOINTS_H = [1, 6, 24, 72] as const;

/** The checkpoint closest to an age, measured on a log scale (so 3 h sits nearer 6 h than 1 h). */
export function nearestCheckpoint(ageH: number): number {
  const a = Math.log(Math.max(ageH, 0.25));
  let best: number = CHECKPOINTS_H[0];
  let bestDist = Infinity;
  for (const c of CHECKPOINTS_H) {
    const d = Math.abs(Math.log(c) - a);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

/** How far an observation may sit from its checkpoint and still count (factor of 1.5 either way). */
export function fitsCheckpoint(ageH: number, checkpointH: number): boolean {
  return ageH >= checkpointH / 1.5 && ageH <= checkpointH * 1.5;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function features(s: PoolSnapshot): Features {
  const liq = Math.max(s.liquidityUsd, 1);
  const trades = s.buysH1 + s.sellsH1;
  // Price change over the window the pool has existed, up to 24 h.
  const changePct = ageHours(s) >= 1 ? s.priceChangeH24 : s.priceChangeH1;
  const ratio = clamp(1 + changePct / 100, 0.001, 1000);
  return {
    logLiquidity: Math.log10(liq),
    turnover: Math.log10(1 + s.volumeH24 / liq),
    buyShare: trades > 0 ? s.buysH1 / trades : 0.5,
    logTraders: Math.log10(1 + s.tradersH24),
    priceMove: Math.log10(ratio),
    fdvToLiquidity: Math.log10(Math.max(s.fdvUsd, 1) / liq),
  };
}
