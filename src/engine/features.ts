import type { Candle, Features } from "./types.ts";

/** Ages (hours since the pool opened) at which we compare tokens. */
export const CHECKPOINTS_H = [1, 6, 24] as const;

/** Length of one price bar. */
export const BAR_MS = 15 * 60_000;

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

/** Sort, drop broken bars, and drop duplicates by start time. */
export function cleanCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: Candle[] = [];
  for (const r of raw) {
    if (!Array.isArray(r) || r.length < 6) continue;
    const c = r.slice(0, 6).map(Number) as Candle;
    if (!c.every(Number.isFinite) || c[4] <= 0 || c[2] <= 0 || seen.has(c[0])) continue;
    seen.add(c[0]);
    out.push(c);
  }
  return out.sort((x, y) => x[0] - y[0]);
}

/** Bars that had fully closed by a moment (ms). */
export function barsUntil(candles: readonly Candle[], untilMs: number): Candle[] {
  return candles.filter((c) => c[0] * 1000 + BAR_MS <= untilMs);
}

/**
 * Features at `atMs`, using only bars that closed by then. Null when the token had no trade yet
 * or its supply is unknown (we cannot compute its value).
 */
export function featuresAt(
  candles: readonly Candle[],
  createdAt: number,
  atMs: number,
  supply: number,
): Features | null {
  if (!(supply > 0)) return null;
  const bars = barsUntil(candles, atMs).filter((c) => c[0] * 1000 + BAR_MS > createdAt);
  if (bars.length === 0) return null;
  const first = bars[0]!;
  const last = bars[bars.length - 1]!;
  const high = Math.max(...bars.map((c) => c[2]));
  const volume = bars.reduce((s, c) => s + c[5], 0);

  const windowStart = Math.floor(createdAt / BAR_MS) * BAR_MS;
  const slots = Math.max(1, Math.round((atMs - windowStart) / BAR_MS));
  const recentFrom = atMs - (atMs - windowStart) / 4;
  const recentVol = bars.filter((c) => c[0] * 1000 >= recentFrom).reduce((s, c) => s + c[5], 0);

  const startPrice = first[1] > 0 ? first[1] : first[4];
  return {
    logValue: Math.log10(Math.max(last[4] * supply, 1)),
    priceMove: Math.log10(last[4] / startPrice),
    drawdown: Math.log10(last[4] / high),
    logVolume: Math.log10(1 + volume),
    activeShare: Math.min(1, bars.length / slots),
    recentShare: volume > 0 ? recentVol / volume : 0,
  };
}
