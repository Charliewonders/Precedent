import { barsUntil, featuresAt, BAR_MS } from "./features.ts";
import type { Band, Candle, History, Precedent } from "./types.ts";

/** How long after the checkpoint we look to see what happened. */
export const HORIZON_H = 48;

/** A token nobody traded for this long before the end of the window counts as abandoned. */
export const ABANDONED_H = 24;

export function band(change: number, abandoned: boolean): Band {
  if (abandoned || change <= -0.9) return "wiped";
  if (change <= -0.5) return "lost";
  if (change < 1) return "held";
  if (change < 4) return "doubled";
  return "moon";
}

/** Plain words for each band, used in the app and the summary sentence. */
export const BAND_WORDS: Record<Band, string> = {
  wiped: "wiped out",
  lost: "lost most of their value (down 50 to 90%)",
  held: "roughly held (between down 50% and up 100%)",
  doubled: "doubled or better (up 2 to 5 times)",
  moon: "went up 5 times or more",
};

/** Last closing price at or before a moment, or null if there was no trade yet. */
function priceAt(candles: readonly Candle[], ms: number): number | null {
  const bars = barsUntil(candles, ms);
  return bars.length ? bars[bars.length - 1]![4] : null;
}

/**
 * What happened to a token between `fromMs` and `fromMs + horizonH`, from its price bars.
 * Null if the window has not finished yet by `fetchedAt` (we cannot know the outcome).
 */
export function outcomeAfter(
  candles: readonly Candle[],
  fromMs: number,
  horizonH: number,
  fetchedAt: number,
): { change: number; band: Band } | null {
  const endMs = fromMs + horizonH * 3_600_000;
  if (endMs > fetchedAt) return null;
  const p0 = priceAt(candles, fromMs);
  const p1 = priceAt(candles, endMs);
  if (p0 === null || p1 === null) return null;
  const quietFrom = endMs - ABANDONED_H * 3_600_000;
  const abandoned = !candles.some((c) => c[0] * 1000 + BAR_MS > quietFrom && c[0] * 1000 < endMs && c[5] > 0);
  const change = p1 / p0 - 1;
  return { change, band: band(change, abandoned) };
}

/** What "wiped out" means, said once in the legend instead of in every sentence. */
export const WIPED_MEANS = "lost 90% or more, or nobody traded it for a day";

/** Hourly price ratios and the last trade, for the replay. Null if there is no price at the start. */
export function pathAfter(
  candles: readonly Candle[],
  fromMs: number,
  horizonH: number,
): { ratio: number[]; lastTradeH: number } | null {
  const p0 = priceAt(candles, fromMs);
  if (p0 === null) return null;
  const ratio: number[] = [];
  for (let t = 0; t <= horizonH; t++) ratio.push(Number(((priceAt(candles, fromMs + t * 3_600_000) ?? p0) / p0).toPrecision(4)));
  const endMs = fromMs + horizonH * 3_600_000;
  const traded = candles.filter((c) => c[0] * 1000 <= endMs && c[5] > 0);
  const last = traded.length ? traded[traded.length - 1]![0] * 1000 : fromMs;
  return { ratio, lastTradeH: Number(Math.max(0, (last - fromMs) / 3_600_000).toFixed(2)) };
}

export type ReplayState = Band | "stopped";

/**
 * What one lookalike looked like at each hour of the replay: its band so far, "stopped" between its last
 * trade and a day of silence, then wiped out. The last hour always equals its final band.
 */
export function replay(ratio: readonly number[], lastTradeH: number, finalBand: Band): ReplayState[] {
  const end = ratio.length - 1;
  return ratio.map((r, t) => {
    if (t === end) return finalBand;
    const quiet = t - lastTradeH >= ABANDONED_H;
    const b = band(r - 1, quiet);
    if (b !== "wiped" && lastTradeH < end - 1 && t > lastTradeH + 1) return "stopped";
    return b;
  });
}

/** Precedents for one past pool, one per checkpoint whose outcome is already known. */
export function precedentsFromHistory(
  h: History,
  checkpoints: readonly number[],
  horizonH = HORIZON_H,
): Precedent[] {
  const out: Precedent[] = [];
  for (const cp of checkpoints) {
    const at = h.createdAt + cp * 3_600_000;
    const features = featuresAt(h.candles, h.createdAt, at, h.supply);
    if (!features) continue;
    const o = outcomeAfter(h.candles, at, horizonH, h.fetchedAt);
    if (!o) continue;
    const path = pathAfter(h.candles, at, horizonH);
    out.push({ pool: h.pool, name: h.name, checkpointH: cp, features, change: o.change, band: o.band, horizonH, ...(path ?? {}) });
  }
  return out;
}
